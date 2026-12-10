import asyncio
import logging
from datetime import date
from types import SimpleNamespace

import httpx
import pytest
from telethon.errors import AccessTokenInvalidError, PhoneCodeInvalidError

import patobarato.main as main_module

from patobarato.config import Settings, get_settings
from patobarato.main import EXIT_CONFIG_ERROR, _supervise, login, main, promos, run
from patobarato.stores.aliexpress_client import AliExpressError, AliPromo

REQUIRED = [
    "TELEGRAM_API_ID",
    "TELEGRAM_API_HASH",
    "TELEGRAM_BOT_TOKEN",
    "SUPABASE_URL",
    "SUPABASE_SERVICE_KEY",
]


@pytest.fixture(autouse=True)
def _no_config(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)  # no .env here
    for name in REQUIRED:
        monkeypatch.delenv(name, raising=False)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_run_without_config_exits_with_clear_error(capsys):
    assert main(["run"]) == EXIT_CONFIG_ERROR

    err = capsys.readouterr().err
    assert "Error de configuración" in err
    for name in REQUIRED:
        assert name in err
    assert "Traceback" not in err


def test_partial_config_names_only_missing_fields(monkeypatch, capsys):
    monkeypatch.setenv("TELEGRAM_API_ID", "1")
    monkeypatch.setenv("TELEGRAM_API_HASH", "hash")

    assert main(["run"]) == EXIT_CONFIG_ERROR

    err = capsys.readouterr().err
    assert "TELEGRAM_BOT_TOKEN" in err
    assert "TELEGRAM_API_ID" not in err


async def _forever(cancelled: list[str], name: str) -> None:
    try:
        await asyncio.Event().wait()
    except asyncio.CancelledError:
        cancelled.append(name)
        raise


async def test_supervise_returns_1_when_a_task_raises(caplog):
    cancelled: list[str] = []

    async def boom() -> None:
        raise RuntimeError("pipeline exploded")

    with caplog.at_level(logging.ERROR, logger="patobarato.main"):
        code = await _supervise(
            pipeline=boom(),
            refresh=_forever(cancelled, "refresh"),
            reader=_forever(cancelled, "reader"),
        )

    assert code == 1
    assert sorted(cancelled) == ["reader", "refresh"]
    [record] = [r for r in caplog.records if r.name == "patobarato.main"]
    assert "pipeline" in record.getMessage()
    assert record.exc_info is not None
    assert "pipeline exploded" in str(record.exc_info[1])


async def test_supervise_returns_1_when_a_task_ends(caplog):
    cancelled: list[str] = []

    async def disconnected() -> None:
        return None

    with caplog.at_level(logging.ERROR, logger="patobarato.main"):
        code = await _supervise(
            pipeline=_forever(cancelled, "pipeline"),
            refresh=_forever(cancelled, "refresh"),
            reader=disconnected(),
        )

    assert code == 1
    assert sorted(cancelled) == ["pipeline", "refresh"]
    messages = [r.getMessage() for r in caplog.records if r.name == "patobarato.main"]
    assert any("reader" in m for m in messages)


class _FailingLoginClient:
    def __init__(self) -> None:
        self.disconnected = False

    async def start(self):
        raise PhoneCodeInvalidError(request=None)

    async def disconnect(self) -> None:
        self.disconnected = True


async def test_login_failure_prints_spanish_message_and_returns_1(monkeypatch, capsys):
    client = _FailingLoginClient()
    monkeypatch.setattr(main_module, "_client", lambda path, settings: client)

    code = await login(SimpleNamespace(telegram_session_path="data/reader.session"))

    assert code == 1
    err = capsys.readouterr().err
    assert "No se pudo iniciar sesión" in err
    assert "Traceback" not in err
    assert client.disconnected


# --- I7: bot connection supervised, bot login failure handled ----------------


class _FakeClient:
    def __init__(self, start_error: Exception | None = None) -> None:
        self.start_error = start_error
        self.disconnected = False
        self.handlers: list = []

    async def connect(self) -> None:
        pass

    async def is_user_authorized(self) -> bool:
        return True

    async def start(self, bot_token=None):
        if self.start_error is not None:
            raise self.start_error
        return self

    async def run_until_disconnected(self) -> None:
        await asyncio.Event().wait()

    def add_event_handler(self, handler, event) -> None:
        self.handlers.append(handler)

    async def disconnect(self) -> None:
        self.disconnected = True


def _run_settings() -> Settings:
    return Settings(
        _env_file=None,
        telegram_api_id=1,
        telegram_api_hash="hash",
        telegram_bot_token="token",
        supabase_url="https://example.supabase.co",
        supabase_service_key="key",
    )


@pytest.fixture
def fake_clients(monkeypatch):
    clients = {"reader": _FakeClient(), "bot": _FakeClient()}

    def make(path, settings):
        return clients["bot"] if path == main_module.BOT_SESSION_PATH else clients["reader"]

    monkeypatch.setattr(main_module, "_client", make)
    monkeypatch.setattr(main_module, "create_client", lambda url, key: object())
    monkeypatch.setattr(main_module, "SupabaseRepository", lambda client: object())
    return clients


async def test_run_supervises_bot_connection(fake_clients, monkeypatch):
    supervised: list[str] = []

    async def fake_supervise(**coros):
        supervised.extend(coros)
        for coro in coros.values():
            coro.close()
        return 1

    monkeypatch.setattr(main_module, "_supervise", fake_supervise)

    assert await run(_run_settings()) == 1

    assert sorted(supervised) == ["admin_jobs", "bot", "pipeline", "reader", "refresh", "scheduler"]
    assert fake_clients["reader"].disconnected
    assert fake_clients["bot"].disconnected


async def test_run_bot_login_failure_is_reported_in_spanish(fake_clients, capsys):
    fake_clients["bot"].start_error = AccessTokenInvalidError(request=None)

    code = await run(_run_settings())

    assert code == 1
    err = capsys.readouterr().err
    assert "No se pudo iniciar el bot" in err
    assert "TELEGRAM_BOT_TOKEN" in err
    assert "Traceback" not in err
    assert fake_clients["reader"].disconnected
    assert fake_clients["bot"].disconnected


@pytest.mark.parametrize("value", ["", "{bad"])
def test_invalid_awin_merchants_gives_friendly_error(monkeypatch, capsys, value):
    for name in REQUIRED:
        monkeypatch.setenv(name, "1")
    monkeypatch.setenv("AWIN_MERCHANTS", value)

    assert main(["run"]) == EXIT_CONFIG_ERROR

    err = capsys.readouterr().err
    assert "Error de configuración" in err
    assert "awin_merchants" in err.lower()
    assert "Traceback" not in err


async def test_backfill_finder_routes_by_store_and_skips_unknown(caplog):
    class FakeStore:
        id = "awin"

        def canonical_url(self, product_id, country):
            return f"https://shop/{product_id}"

        async def find_image(self, product_id, canonical_url):
            return f"img:{canonical_url}"

    class FakeRegistry:
        def get(self, store_id):
            return FakeStore() if store_id == "awin" else None

    finder = main_module._RegistryBackfillFinder(FakeRegistry())
    assert await finder.find("p1", "ES", "awin") == "img:https://shop/p1"
    assert await finder.find("p1", "ES", "awin", "") == "img:https://shop/p1"
    # The stored product url wins over the rebuilt one.
    assert await finder.find("p1", "ES", "awin", "https://shop/real/p1") == "img:https://shop/real/p1"
    with caplog.at_level(logging.WARNING):
        assert await finder.find("p1", "ES", "nope") is None
    assert "nope" in caplog.text


def _ali_settings(**kw) -> Settings:
    return Settings(
        _env_file=None,
        telegram_api_id=1,
        telegram_api_hash="hash",
        telegram_bot_token="token",
        supabase_url="https://example.supabase.co",
        supabase_service_key="key",
        **kw,
    )


def test_build_runners_includes_aliexpress_with_credentials():
    import httpx

    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.registry import build_registry

    settings = _ali_settings(
        aliexpress_app_key="k", aliexpress_app_secret="s", aliexpress_tracking_id="t"
    )
    http = httpx.AsyncClient()
    registry = build_registry(settings, http, http)

    runners = main_module.build_runners(registry, InMemoryRepository(), settings, lambda: None)

    assert [r.type for r in runners] == [
        "aliexpress_api", "event_promos", "aliexpress_deal_check", "guide_aliexpress", "guide_links", "guide_prices"
    ]


def test_no_runner_without_aliexpress_credentials():
    import httpx

    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.registry import build_registry

    http = httpx.AsyncClient()
    without = _ali_settings()
    with_creds = _ali_settings(
        aliexpress_app_key="k", aliexpress_app_secret="s", aliexpress_tracking_id="t"
    )

    def types(settings):
        registry = build_registry(settings, http, http)
        return [
            r.type
            for r in main_module.build_runners(registry, InMemoryRepository(), settings, lambda: None)
        ]

    assert "event_promos" not in types(without)
    assert "event_promos" in types(with_creds)


def test_build_runners_is_empty_without_credentials():
    import httpx

    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.registry import build_registry

    settings = _ali_settings()
    http = httpx.AsyncClient()
    registry = build_registry(settings, http, http)

    assert [
        r.type for r in main_module.build_runners(registry, InMemoryRepository(), settings, lambda: None)
    ] == ["guide_prices"]


def test_build_runners_includes_product_enrich_only_with_deepseek_key():
    import httpx

    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.registry import build_registry

    http = httpx.AsyncClient()
    without = _ali_settings()
    with_key = _ali_settings(deepseek_api_key="sk-test")

    def types(settings):
        registry = build_registry(settings, http, http)
        return [r.type for r in main_module.build_runners(registry, InMemoryRepository(), settings, lambda: None)]

    assert "product_enrich" not in types(without)
    assert "product_enrich" in types(with_key)


def test_build_runners_includes_awin_with_publisher_and_token():
    import httpx

    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.registry import build_registry

    # No merchant ids in settings: a source row's config.merchants may supply them.
    settings = _ali_settings(awin_publisher_id="999", awin_api_token="tok")
    http = httpx.AsyncClient()
    registry = build_registry(settings, http, http)

    runners = main_module.build_runners(registry, InMemoryRepository(), settings, lambda: None, http)

    assert [r.type for r in runners] == ["awin_promotions", "awin_feeds", "guide_prices"]


def test_build_runners_includes_awin_feeds_with_credentials():
    import httpx

    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.registry import build_registry

    settings = _ali_settings(awin_publisher_id="999", awin_api_token="tok")
    http = httpx.AsyncClient()
    runners = main_module.build_runners(
        build_registry(settings, http, http), InMemoryRepository(), settings, lambda: None, http
    )

    promotions, feeds = runners[0], runners[1]
    assert feeds.type == "awin_feeds"
    assert feeds._client is promotions._client


def test_build_runners_skips_awin_without_token_or_publisher():
    import httpx

    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.registry import build_registry

    http = httpx.AsyncClient()
    for kw in (
        {"awin_publisher_id": "999", "awin_merchants": {"pccomponentes": 1234}},  # no token
        {"awin_api_token": "tok", "awin_merchants": {"pccomponentes": 1234}},  # no publisher
    ):
        settings = _ali_settings(**kw)
        registry = build_registry(settings, http, http)
        assert [
            r.type
            for r in main_module.build_runners(registry, InMemoryRepository(), settings, lambda: None, http)
        ] == ["guide_prices"]


def test_build_runners_passes_guide_price_delay():
    import httpx

    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.registry import build_registry

    settings = _ali_settings(guide_price_delay_seconds=0.25)
    http = httpx.AsyncClient()
    registry = build_registry(settings, http, http)

    (runner,) = main_module.build_runners(registry, InMemoryRepository(), settings, lambda: None)

    assert runner.type == "guide_prices"
    assert runner._delay == 0.25


# --- promos command ---------------------------------------------------------


def _promo_settings(**overrides):
    values = {
        "aliexpress_app_key": "k",
        "aliexpress_app_secret": "s",
        "aliexpress_tracking_id": "t",
        "http_timeout_seconds": 5,
    }
    values.update(overrides)
    return SimpleNamespace(**values)


def _fake_client(result=None, error: Exception | None = None):
    class _Client:
        def __init__(self, http, app_key, app_secret, tracking_id) -> None:
            pass

        async def featured_promos(self):
            if error is not None:
                raise error
            return result

    return _Client


async def test_promos_lists_campaigns(monkeypatch, capsys):
    promos_found = [
        AliPromo("11.11 Big Sale", date(2026, 11, 1), date(2026, 11, 11)),
        AliPromo("Sin fechas", None, None),
    ]
    monkeypatch.setattr(main_module, "AliExpressClient", _fake_client(promos_found))

    code = await promos(_promo_settings())

    assert code == 0
    lines = capsys.readouterr().out.splitlines()
    assert lines[0] == "Campaña                                  Inicio      Fin"
    assert lines[1] == f"{'11.11 Big Sale':<40} {'2026-11-01':>10}  {'2026-11-11':>10}"
    assert lines[2] == f"{'Sin fechas':<40} {'—':>10}  {'—':>10}"


async def test_promos_without_credentials_exits_1(capsys):
    code = await promos(_promo_settings(aliexpress_tracking_id=None))

    assert code == 1
    captured = capsys.readouterr()
    assert captured.out == ""
    assert captured.err.strip() == (
        "Faltan las credenciales de AliExpress "
        "(ALIEXPRESS_APP_KEY, ALIEXPRESS_APP_SECRET, ALIEXPRESS_TRACKING_ID)."
    )


@pytest.mark.parametrize(
    "error",
    [AliExpressError("7", "boom"), httpx.ConnectError("down")],
)
async def test_promos_api_error_exits_1(monkeypatch, capsys, error):
    monkeypatch.setattr(main_module, "AliExpressClient", _fake_client(error=error))

    code = await promos(_promo_settings())

    assert code == 1
    err = capsys.readouterr().err
    assert err.startswith(f"No se pudieron listar las campañas: {type(error).__name__}: ")
    assert "Traceback" not in err


def test_main_dispatches_promos(monkeypatch):
    seen = []

    async def fake_promos(settings):
        seen.append(settings)
        return 0

    monkeypatch.setattr(main_module, "get_settings", lambda: "settings")
    monkeypatch.setattr(main_module, "promos", fake_promos)

    assert main(["promos"]) == 0
    assert seen == ["settings"]


def test_build_runners_adds_telegram_runners_only_with_bot():
    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.registry import build_registry

    settings = _ali_settings()
    http = httpx.AsyncClient()
    registry = build_registry(settings, http, http)
    repo = InMemoryRepository()

    without = main_module.build_runners(registry, repo, settings, lambda: None)
    with_bot = main_module.build_runners(registry, repo, settings, lambda: None, bot=object())

    for runner_type in ("channel_stats", "ended_posts", "guide_announce"):
        assert runner_type not in [r.type for r in without]
        assert runner_type in [r.type for r in with_bot]


# --- guide-prices command ---------------------------------------------------


@pytest.mark.asyncio
async def test_guide_prices_runs_refresher_once_without_telegram(monkeypatch, capsys):
    from patobarato.storage.repository import InMemoryRepository

    repo = InMemoryRepository()
    runs: list[str] = []

    class FakeRefresher:
        type = "guide_prices"

        def __init__(self, registry, repo_arg, clock, delay_seconds):
            assert repo_arg is repo
            assert delay_seconds == 1.5

        async def run(self, source):
            runs.append(source.type)

    monkeypatch.setattr(main_module, "create_client", lambda url, key: object())
    monkeypatch.setattr(main_module, "SupabaseRepository", lambda client: repo)
    monkeypatch.setattr(main_module, "GuidePriceRefresher", FakeRefresher)
    monkeypatch.setattr(
        main_module, "_client", lambda *a, **k: pytest.fail("Telegram must not be used")
    )

    assert await main_module.guide_prices(_ali_settings()) == 0
    assert runs == ["guide_prices"]
    assert "Precios de guías actualizados" in capsys.readouterr().out


def test_main_accepts_guide_prices_command(monkeypatch):
    called = []
    monkeypatch.setattr(main_module, "get_settings", lambda: _ali_settings())

    async def fake(settings):
        called.append(settings)
        return 0

    monkeypatch.setattr(main_module, "guide_prices", fake)
    assert main(["guide-prices"]) == 0
    assert len(called) == 1


# --- check-deals command ----------------------------------------------------


def _patch_check_deals(monkeypatch, summary, **settings_kw):
    """Fakes everything check_deals builds; returns (events, built, settings)."""
    events: list = []
    built: dict = {}

    class FakeChecker:
        def __init__(self, registry, repo, **kwargs):
            built.update(kwargs)

        async def run(self, dry_run=False):
            events.append(("run", dry_run))
            return summary

    class FakeRevalidator:
        def __init__(self, http, url, secret):
            built["revalidator"] = (url, secret)

        async def revalidate(self):
            events.append("revalidate")

    def no_telegram(*args, **kwargs):
        pytest.fail("check-deals must not use Telegram")

    monkeypatch.setattr(main_module, "_client", no_telegram)
    monkeypatch.setattr(main_module, "create_client", lambda url, key: object())
    monkeypatch.setattr(main_module, "SupabaseRepository", lambda client: object())
    monkeypatch.setattr(main_module, "build_registry", lambda *a, **k: object())
    monkeypatch.setattr(main_module, "DealChecker", FakeChecker)
    monkeypatch.setattr(main_module, "WebRevalidator", FakeRevalidator)
    return events, built, _ali_settings(**settings_kw)


@pytest.mark.asyncio
async def test_check_deals_passes_settings_limits_and_revalidates_without_telegram(
    monkeypatch, capsys
):
    from patobarato.sources.deal_check import CheckSummary

    events, built, settings = _patch_check_deals(
        monkeypatch,
        CheckSummary(checked=3, ended=2),
        check_deals_limit=7,
        guide_price_delay_seconds=0.25,
        web_revalidate_url="https://web/api/revalidate",
        revalidate_secret="s",
    )

    assert await main_module.check_deals(settings) == 0
    assert built["limit"] == 7 and "edit_limit" not in built
    assert built["delay_seconds"] == 0.25
    assert events == [("run", False), "revalidate"]
    assert "Comprobadas 3" in capsys.readouterr().out


@pytest.mark.asyncio
async def test_check_deals_revalidates_for_stale_only(monkeypatch):
    from patobarato.sources.deal_check import CheckSummary

    events, _, settings = _patch_check_deals(
        monkeypatch,
        CheckSummary(stale_ended=5),
        web_revalidate_url="https://web/api/revalidate",
        revalidate_secret="s",
    )
    assert await main_module.check_deals(settings) == 0
    assert "revalidate" in events


@pytest.mark.asyncio
async def test_check_deals_skips_revalidate_without_ended_or_on_dry_run(monkeypatch):
    from patobarato.sources.deal_check import CheckSummary

    keys = {"web_revalidate_url": "https://web/api/revalidate", "revalidate_secret": "s"}
    events, _, settings = _patch_check_deals(monkeypatch, CheckSummary(checked=4, kept=4), **keys)
    await main_module.check_deals(settings)
    assert "revalidate" not in events

    events, _, settings = _patch_check_deals(
        monkeypatch, CheckSummary(ended=2, dry_run=True), **keys
    )
    await main_module.check_deals(settings, dry_run=True)
    assert ("run", True) in events
    assert "revalidate" not in events


@pytest.mark.asyncio
async def test_check_deals_tells_to_revalidate_by_hand_without_variables(monkeypatch, capsys):
    from patobarato.sources.deal_check import CheckSummary

    events, _, settings = _patch_check_deals(monkeypatch, CheckSummary(ended=1))
    await main_module.check_deals(settings)
    assert "revalida la web a mano" in capsys.readouterr().out
    assert "revalidate" not in events


def test_main_check_deals_passes_dry_run(monkeypatch):
    calls = []
    monkeypatch.setattr(main_module, "get_settings", lambda: _ali_settings())

    async def fake(settings, dry_run=False):
        calls.append(dry_run)
        return 0

    monkeypatch.setattr(main_module, "check_deals", fake)
    assert main(["check-deals", "--dry-run"]) == 0
    assert main(["check-deals"]) == 0
    assert calls == [True, False]


async def test_backfill_finder_skips_neumaticos():
    class FakeStore:
        id = "neumaticos"

        def canonical_url(self, product_id, country):
            return f"https://shop/{product_id}"

        async def find_image(self, product_id, canonical_url):
            raise AssertionError("neumaticos pages must not be scraped for images")

    class FakeRegistry:
        def get(self, store_id):
            return FakeStore()

    finder = main_module._RegistryBackfillFinder(FakeRegistry())
    assert await finder.find("p1", "ES", "neumaticos", "https://shop/real/p1") is None


def test_build_runners_passes_indexnow_to_the_guide_announcer():
    import httpx

    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.registry import build_registry

    settings = _ali_settings()
    http = httpx.AsyncClient()
    sentinel = object()
    runners = main_module.build_runners(
        build_registry(settings, http, http),
        InMemoryRepository(),
        settings,
        lambda: None,
        http,
        bot=object(),
        indexnow=sentinel,
    )
    [announcer] = [r for r in runners if r.type == "guide_announce"]
    assert announcer._indexnow is sentinel


# --- Amazon Creators API ------------------------------------------------------


def _runner_types(settings):
    import httpx

    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.registry import build_registry

    http = httpx.AsyncClient()
    registry = build_registry(settings, http, http)
    return [r.type for r in main_module.build_runners(registry, InMemoryRepository(), settings, lambda: None)]


def test_build_runners_includes_amazon_api_only_with_both_credentials():
    assert "amazon_api" not in _runner_types(_ali_settings())
    assert "amazon_api" not in _runner_types(_ali_settings(amazon_creators_credential_id="id"))
    assert "amazon_api" in _runner_types(
        _ali_settings(amazon_creators_credential_id="id", amazon_creators_credential_secret="secret")
    )


@pytest.mark.asyncio
async def test_amazon_api_command_reads_once_without_telegram(monkeypatch, capsys):
    from patobarato.storage.repository import InMemoryRepository

    repo = InMemoryRepository()
    built: list[tuple] = []
    runs: list[str] = []

    class FakeClient:
        def __init__(self, http, credential_id, credential_secret, partner_tag, version):
            built.append((credential_id, credential_secret, partner_tag, version))

    class FakeRefresher:
        type = "amazon_api"

        def __init__(self, api, repo_arg, clock):
            assert repo_arg is repo

        async def run(self, source):
            runs.append(f"{source.type}:{source.country}")

    monkeypatch.setattr(main_module, "create_client", lambda url, key: object())
    monkeypatch.setattr(main_module, "SupabaseRepository", lambda client: repo)
    monkeypatch.setattr(main_module, "CreatorsApiClient", FakeClient)
    monkeypatch.setattr(main_module, "AmazonApiRefresher", FakeRefresher)
    monkeypatch.setattr(main_module, "_client", lambda *a, **k: pytest.fail("Telegram must not be used"))

    settings = _ali_settings(amazon_creators_credential_id="id", amazon_creators_credential_secret="secret")
    assert await main_module.amazon_api(settings) == 0
    assert built == [("id", "secret", "patobarato-21", "3.2")]
    assert runs == ["amazon_api:ES"]
    assert "Precios y fotos de Amazon leídos de su API" in capsys.readouterr().out


@pytest.mark.asyncio
async def test_amazon_api_command_without_credentials_exits_1(capsys):
    assert await main_module.amazon_api(_ali_settings()) == 1
    assert "AMAZON_CREATORS_CREDENTIAL_ID" in capsys.readouterr().err


@pytest.mark.asyncio
async def test_amazon_api_command_reports_an_api_error_without_a_traceback(monkeypatch, capsys):
    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.amazon_creators import CreatorsApiError

    class FailingRefresher:
        type = "amazon_api"

        def __init__(self, *a, **k):
            pass

        async def run(self, source):
            raise CreatorsApiError("getItems failed: HTTP 403 (AccessDeniedException, AssociateNotEligible)")

    monkeypatch.setattr(main_module, "create_client", lambda url, key: object())
    monkeypatch.setattr(main_module, "SupabaseRepository", lambda client: InMemoryRepository())
    monkeypatch.setattr(main_module, "AmazonApiRefresher", FailingRefresher)
    settings = _ali_settings(amazon_creators_credential_id="id", amazon_creators_credential_secret="secret")
    assert await main_module.amazon_api(settings) == 1
    assert "AssociateNotEligible" in capsys.readouterr().err


def test_main_accepts_amazon_api_command(monkeypatch):
    called = []
    monkeypatch.setattr(main_module, "get_settings", lambda: _ali_settings())

    async def fake(settings):
        called.append(settings)
        return 0

    monkeypatch.setattr(main_module, "amazon_api", fake)
    assert main_module.main(["amazon-api"]) == 0
    assert len(called) == 1


def test_tagline_writer_needs_deepseek_and_can_be_switched_off():
    from patobarato.storage.repository import InMemoryRepository

    repo = InMemoryRepository()
    assert main_module._tagline_writer(_ali_settings(), repo) is None
    assert main_module._tagline_writer(_ali_settings(deepseek_api_key="k", post_taglines=False), repo) is None
    assert main_module._tagline_writer(_ali_settings(deepseek_api_key="k"), repo) is not None


def test_build_runners_includes_product_facets_only_with_deepseek_key():
    assert "product_facets" not in _runner_types(_ali_settings())
    assert "product_facets" in _runner_types(_ali_settings(deepseek_api_key="k"))


def test_the_refresher_uses_the_shared_creators_client_when_given_one():
    import httpx

    from patobarato.storage.repository import InMemoryRepository
    from patobarato.stores.registry import build_registry

    settings = _ali_settings(amazon_creators_credential_id="id", amazon_creators_credential_secret="secret")
    assert main_module._has_creators(settings) and not main_module._has_creators(_ali_settings())
    http = httpx.AsyncClient()
    shared = main_module._creators_client(settings, http)
    runners = main_module.build_runners(
        build_registry(settings, http, http), InMemoryRepository(), settings, lambda: None, creators=shared
    )
    refresher = next(r for r in runners if r.type == "amazon_api")
    assert refresher._api is shared


def test_build_runners_includes_deal_expiry_only_with_the_creators_credentials():
    assert "deal_expiry" not in _runner_types(_ali_settings())
    assert "deal_expiry" in _runner_types(
        _ali_settings(amazon_creators_credential_id="id", amazon_creators_credential_secret="secret")
    )


def test_logging_setup_silences_the_http_client_request_lines():
    import logging

    from patobarato.main import configure_logging

    # httpx logs every request URL at INFO, and some carry keys (the Awin data feed key, signed calls).
    configure_logging()
    assert logging.getLogger("httpx").level == logging.WARNING
