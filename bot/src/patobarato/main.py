"""Command-line entrypoint: ``python -m patobarato login|run|backfill-images|promos``."""

import argparse
import asyncio
import logging
import sys
from collections.abc import Callable, Coroutine
from datetime import datetime
from pathlib import Path
from typing import Any

import httpx
from pydantic import ValidationError
from pydantic_settings import SettingsError
from supabase import create_client
from telethon import TelegramClient

from patobarato.admin.jobs import JobRunner
from patobarato.admin.posts import PostService
from patobarato.admin.revalidate import RevalidateError, WebRevalidator
from patobarato.admin.users import UserAdmin
from patobarato.alerts.checker import PriceAlertChecker, Sender
from patobarato.alerts.service import AlertService
from patobarato.alerts.telegram_bot import make_sender, register_handlers
from patobarato.config import Settings, get_settings
from patobarato.core.backfill import backfill_images
from patobarato.core.pipeline import Pipeline, utcnow
from patobarato.enrich.deepseek import DeepSeekClient
from patobarato.enrich.draft_writer import DraftWriter
from patobarato.enrich.tagline import TaglineWriter
from patobarato.models import ApiSource
from patobarato.parsing.links import UrlResolver
from patobarato.publishing.photo_download import download_photo
from patobarato.publishing.telegram_publisher import TelegramPublisher
from patobarato.sources.aliexpress_deal_check import AliExpressDealChecker
from patobarato.sources.aliexpress_source import AliExpressSource
from patobarato.sources.amazon_api_refresh import AmazonApiReader, AmazonApiRefresher, reading_sink
from patobarato.sources.api_scheduler import ApiScheduler, ApiSourceRunner
from patobarato.sources.awin_feeds import AwinFeedsSource
from patobarato.sources.awin_source import AwinClient, AwinPromotionsSource
from patobarato.sources.channel_stats import ChannelStatsSource
from patobarato.sources.deal_check import DealChecker
from patobarato.sources.deal_expiry import DealExpirySource
from patobarato.sources.ended_posts import EndedPostsSource
from patobarato.sources.event_promos import EventPromosSource
from patobarato.sources.guide_aliexpress import GuideAliExpressMatcher
from patobarato.sources.guide_links import GuideLinkChecker
from patobarato.publishing.indexnow import IndexNowNotifier, IndexNowSender
from patobarato.sources.guide_announce import GuideAnnouncer
from patobarato.sources.guide_prices import GuidePriceRefresher
from patobarato.sources.product_enrich import ProductEnricher
from patobarato.sources.product_facets import ProductFacetsRunner
from patobarato.sources.telegram_listener import TelegramListener, make_photo_provider
from patobarato.storage.repository import Repository
from patobarato.storage.supabase_repo import SupabaseRepository
from patobarato.stores.aliexpress import AliExpressStore
from patobarato.stores.aliexpress_client import AliExpressClient, AliExpressError
from patobarato.stores.amazon_creators import CreatorsApiClient, CreatorsApiError
from patobarato.stores.registry import StoreRegistry, build_registry

logger = logging.getLogger("patobarato.main")

BOT_SESSION_PATH = "data/bot.session"
ALERTS_SESSION_PATH = "data/alerts.session"
LOGIN_FIRST_MESSAGE = "Ejecuta primero: docker compose run --rm bot login"
BOT_START_FAILED_MESSAGE = "No se pudo iniciar el bot (revisa TELEGRAM_BOT_TOKEN)"
EXIT_CONFIG_ERROR = 2


def _client(session_path: str, settings: Settings) -> TelegramClient:
    Path(session_path).parent.mkdir(parents=True, exist_ok=True)
    return TelegramClient(
        session_path, settings.telegram_api_id, settings.telegram_api_hash
    )


async def login(settings: Settings) -> int:
    client = _client(settings.telegram_session_path, settings)
    try:
        await client.start()
        me = await client.get_me()
        print(f"Sesión iniciada como {me.first_name} (id {me.id}).")
        return 0
    except Exception as e:
        logger.debug("Login failed", exc_info=True)
        print(f"No se pudo iniciar sesión: {e}", file=sys.stderr)
        return 1
    finally:
        await client.disconnect()


async def _supervise(**named_coros: Coroutine[Any, Any, Any]) -> int:
    """Runs the coroutines until the first one ends or raises, then stops the rest.

    None of them should ever finish, so any finish is reported as a failure (1).
    """
    tasks = {
        asyncio.create_task(coro, name=name): name for name, coro in named_coros.items()
    }
    done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    for task in pending:
        task.cancel()
    await asyncio.gather(*pending, return_exceptions=True)
    for task in done:
        name = tasks[task]
        if task.cancelled():
            logger.error("Task %s was cancelled; stopping", name)
        elif (exc := task.exception()) is not None:
            logger.error("Task %s failed; stopping", name, exc_info=exc)
        else:
            logger.error("Task %s ended unexpectedly; stopping", name)
    return 1


class _RegistryBackfillFinder:
    """Routes each backfill row to the store it belongs to; unregistered stores are skipped.

    Neumaticos.es is skipped too: its og:image may be a generic logo, which would replace the guide's
    placeholder image (web_guide_items uses coalesce(guide image, product image)).
    """

    _SKIPPED_STORES = frozenset({"neumaticos"})

    def __init__(self, registry: StoreRegistry) -> None:
        self._registry = registry

    async def find(
        self, store_product_id: str, country: str, store: str, url: str = ""
    ) -> str | None:
        if store in self._SKIPPED_STORES:
            return None
        adapter = self._registry.get(store)
        if adapter is None:
            logger.warning("Backfill skipped %s: store %s is not registered", store_product_id, store)
            return None
        # The stored URL is the real product page; the rebuilt one is only a fallback.
        page_url = url or adapter.canonical_url(store_product_id, country)
        return await adapter.find_image(store_product_id, page_url)


def build_runners(
    registry: StoreRegistry,
    repo: Repository,
    settings: Settings,
    clock: Callable[[], datetime],
    http: httpx.AsyncClient | None = None,
    bot: TelegramClient | None = None,
    alerts_send: Sender | None = None,
    indexnow: IndexNowSender | None = None,
    creators: CreatorsApiClient | None = None,
) -> list[ApiSourceRunner]:
    """API source runners available with the configured credentials."""
    runners: list[ApiSourceRunner] = []
    ali_store = registry.get("aliexpress")
    if isinstance(ali_store, AliExpressStore):
        runners.append(AliExpressSource(ali_store.client, repo, settings, clock))
        runners.append(EventPromosSource(ali_store.client, repo, clock))
        runners.append(AliExpressDealChecker(registry, repo, clock))
        runners.append(
            GuideAliExpressMatcher(
                ali_store.client, repo, lambda pid: ali_store.canonical_url(pid, "ES"), clock
            )
        )
        runners.append(
            GuideLinkChecker(ali_store.client, repo, lambda pid: ali_store.canonical_url(pid, "ES"), clock)
        )
    # Merchant ids may come from settings or from each source row's config.merchants;
    # the source itself warns and does nothing when it ends up with none.
    if settings.awin_publisher_id and settings.awin_api_token:
        client = AwinClient(
            http or httpx.AsyncClient(timeout=settings.http_timeout_seconds),
            settings.awin_publisher_id,
            settings.awin_api_token,
            settings.awin_datafeed_key,
        )
        runners.append(AwinPromotionsSource(client, repo, settings))
        runners.append(AwinFeedsSource(client, repo, settings, clock))
    runners.append(
        GuidePriceRefresher(registry, repo, clock, delay_seconds=settings.guide_price_delay_seconds)
    )
    if settings.amazon_creators_credential_id and settings.amazon_creators_credential_secret:
        # One client for the whole bot when given: Amazon wants a single access token per hour.
        creators = creators or _creators_client(
            settings, http or httpx.AsyncClient(timeout=settings.http_timeout_seconds)
        )
        runners.append(AmazonApiRefresher(creators, repo, clock))
        # The readings say when Amazon's promotions end: the deals are ended at that time.
        runners.append(DealExpirySource(repo, clock))
    if settings.deepseek_api_key:
        deepseek = DeepSeekClient(
            httpx.AsyncClient(timeout=60.0),  # LLM answers take longer than the shared timeout
            settings.deepseek_api_key,
            model=settings.deepseek_model,
        )
        runners.append(ProductEnricher(deepseek, repo, clock))
        runners.append(ProductFacetsRunner(deepseek, repo, clock))
    if alerts_send is not None:
        runners.append(PriceAlertChecker(repo, registry, alerts_send, settings.site_url, clock))
    if bot is not None:
        runners.append(ChannelStatsSource(bot, repo, settings.target_channel, clock))
        download_http = http or httpx.AsyncClient(timeout=settings.http_timeout_seconds)
        publisher = TelegramPublisher(bot, settings.target_channel)

        def download(url: str):
            return download_photo(download_http, url)

        posts = PostService(repo, publisher, registry, download, utcnow, web_links_site(settings))
        runners.append(EndedPostsSource(repo, posts, clock))
        runners.append(
            GuideAnnouncer(repo, publisher, download, settings.site_url, clock, indexnow=indexnow)
        )
    return runners


async def run(settings: Settings) -> int:
    reader = _client(settings.telegram_session_path, settings)
    await reader.connect()
    if not await reader.is_user_authorized():
        await reader.disconnect()
        print(LOGIN_FIRST_MESSAGE, file=sys.stderr)
        return 1

    bot = _client(BOT_SESSION_PATH, settings)
    try:
        await bot.start(bot_token=settings.telegram_bot_token)
    except Exception as e:
        logger.debug("Bot login failed", exc_info=True)
        print(f"{BOT_START_FAILED_MESSAGE}: {e}", file=sys.stderr)
        await bot.disconnect()
        await reader.disconnect()
        return 1

    alerts: TelegramClient | None = None
    if settings.alerts_bot_token:
        alerts = _client(ALERTS_SESSION_PATH, settings)
        try:
            await alerts.start(bot_token=settings.alerts_bot_token)
        except Exception as e:
            # The alerts bot is optional: the rest keeps running without it.
            logger.error("Alerts bot login failed: %s: %s", type(e).__name__, e)
            await alerts.disconnect()
            alerts = None

    async with (
        httpx.AsyncClient(timeout=settings.http_timeout_seconds) as http,
        httpx.AsyncClient(timeout=settings.http_timeout_seconds, http2=True) as amazon_http,
    ):
        resolver = UrlResolver(http)
        supabase_client = create_client(settings.supabase_url, settings.supabase_service_key)
        repo = SupabaseRepository(supabase_client)
        publisher = TelegramPublisher(bot, settings.target_channel)
        creators = _creators_client(settings, http) if _has_creators(settings) else None
        registry = build_registry(
            settings,
            http,
            amazon_http,
            amazon_api=creators,
            amazon_readings=repo,
            on_amazon_reading=reading_sink(repo) if creators is not None else None,
            catalog=lambda store, url: repo.find_catalog_product(store, url),
        )
        indexnow = IndexNowNotifier(http, settings.indexnow_key, settings.site_url)
        amazon_reader = AmazonApiReader(creators, repo) if creators is not None else None
        pipeline = Pipeline(
            repo,
            resolver,
            publisher,
            make_photo_provider(reader, resolver),
            settings,
            registry=registry,
            image_downloader=lambda url: download_photo(http, url),
            indexnow=indexnow,
            tagline_writer=_tagline_writer(settings, repo),
            amazon_reader=amazon_reader,
        )
        if alerts is not None:
            register_handlers(alerts, AlertService(repo, registry, resolver, settings.site_url))
        scheduler = ApiScheduler(
            repo,
            build_runners(
                registry,
                repo,
                settings,
                utcnow,
                http,
                bot=bot,
                alerts_send=make_sender(alerts) if alerts is not None else None,
                indexnow=indexnow,
                creators=creators,
            ),
        )
        runner = JobRunner(
            repo,
            PostService(
                repo,
                publisher,
                registry,
                lambda url: download_photo(http, url),
                utcnow,
                web_links_site(settings),
                amazon_reader,
            ),
            pipeline,
            UserAdmin(supabase_client, repo, settings.admin_url),
            WebRevalidator(http, settings.web_revalidate_url, settings.revalidate_secret),
            settings.admin_jobs_poll_seconds,
            idle_poll_seconds=settings.admin_jobs_idle_poll_seconds,
            drafter=DraftWriter(
                DeepSeekClient(
                    httpx.AsyncClient(timeout=60.0),
                    settings.deepseek_api_key,
                    model=settings.deepseek_model,
                ),
                repo,
            )
            if settings.deepseek_api_key
            else None,
        )
        listener = TelegramListener(
            reader,
            repo,
            pipeline,
            target=settings.target_channel,
            refresh_seconds=settings.sources_refresh_seconds,
            country=settings.default_country,
        )
        await listener.start()
        logger.info("PatoBarato en marcha; publicando en %s", settings.target_channel)
        try:
            tasks = dict(
                pipeline=pipeline.run(),
                scheduler=scheduler.run(),
                refresh=listener.run_refresh_loop(),
                admin_jobs=runner.run(),
                reader=reader.run_until_disconnected(),
                bot=bot.run_until_disconnected(),
            )
            if alerts is not None:
                tasks["alerts_bot"] = alerts.run_until_disconnected()
                logger.info("Bot de alertas de precio en marcha")
            return await _supervise(**tasks)
        finally:
            await reader.disconnect()
            await bot.disconnect()
            if alerts is not None:
                await alerts.disconnect()


async def backfill(settings: Settings) -> int:
    repo = SupabaseRepository(
        create_client(settings.supabase_url, settings.supabase_service_key)
    )
    async with httpx.AsyncClient(timeout=settings.http_timeout_seconds) as http:
        found, missing = await backfill_images(
            repo, _RegistryBackfillFinder(build_registry(settings, http, http))
        )
    print(f"Imágenes encontradas: {found}. Sin imagen: {missing}.")
    return 0


PROMOS_HEADER = "Campaña                                  Inicio      Fin"
ALIEXPRESS_CREDENTIALS_MESSAGE = (
    "Faltan las credenciales de AliExpress "
    "(ALIEXPRESS_APP_KEY, ALIEXPRESS_APP_SECRET, ALIEXPRESS_TRACKING_ID)."
)


async def promos(settings: Settings) -> int:
    """Lists the featured AliExpress campaigns so their exact names can be copied."""
    if not (
        settings.aliexpress_app_key
        and settings.aliexpress_app_secret
        and settings.aliexpress_tracking_id
    ):
        print(ALIEXPRESS_CREDENTIALS_MESSAGE, file=sys.stderr)
        return 1
    async with httpx.AsyncClient(timeout=settings.http_timeout_seconds) as http:
        client = AliExpressClient(
            http,
            settings.aliexpress_app_key,
            settings.aliexpress_app_secret,
            settings.aliexpress_tracking_id,
        )
        try:
            found = await client.featured_promos()
        except (AliExpressError, httpx.HTTPError) as e:
            print(
                f"No se pudieron listar las campañas: {type(e).__name__}: {e}",
                file=sys.stderr,
            )
            return 1
    print(PROMOS_HEADER)
    for p in found:
        start = p.start.isoformat() if p.start else None
        end = p.end.isoformat() if p.end else None
        print(f"{p.name:<40} {start or '—':>10}  {end or '—':>10}")
    return 0


AMAZON_API_NO_CREDENTIALS_MESSAGE = (
    "Faltan AMAZON_CREATORS_CREDENTIAL_ID y AMAZON_CREATORS_CREDENTIAL_SECRET en el .env "
    "(se crean en Afiliados de Amazon > Herramientas > Creators API)."
)
AMAZON_API_DONE_MESSAGE = "Precios y fotos de Amazon leídos de su API (detalle en el registro de arriba)."


def _creators_client(settings: Settings, http: httpx.AsyncClient) -> CreatorsApiClient:
    return CreatorsApiClient(
        http,
        settings.amazon_creators_credential_id or "",
        settings.amazon_creators_credential_secret or "",
        settings.affiliate_tag,
        version=settings.amazon_creators_version,
    )


async def amazon_api(settings: Settings) -> int:
    """Reads the Amazon prices and photos from the Creators API once, without Telegram: checks the
    credentials and fills ``amazon_api_items`` (safe to run beside the live bot)."""
    if not (settings.amazon_creators_credential_id and settings.amazon_creators_credential_secret):
        print(AMAZON_API_NO_CREDENTIALS_MESSAGE, file=sys.stderr)
        return 1
    repo = SupabaseRepository(
        create_client(settings.supabase_url, settings.supabase_service_key)
    )
    async with httpx.AsyncClient(timeout=settings.http_timeout_seconds) as http:
        refresher = AmazonApiRefresher(_creators_client(settings, http), repo, utcnow)
        try:
            await refresher.run(
                ApiSource(
                    id=0,
                    type=refresher.type,
                    identifier="creators",
                    country=settings.default_country,
                    config={},
                    every_minutes=0,
                    hashtags=[],
                    last_run_at=None,
                )
            )
        except (CreatorsApiError, ValueError) as e:
            # No traceback: the message already names the HTTP status and Amazon's reason, nothing secret.
            print(f"La API de Amazon ha fallado: {e}", file=sys.stderr)
            return 1
    print(AMAZON_API_DONE_MESSAGE)
    return 0


GUIDE_PRICES_DONE_MESSAGE = "Precios de guías actualizados (detalle en el registro de arriba)."


async def guide_prices(settings: Settings) -> int:
    """Refreshes the guide prices once, without Telegram (safe to run beside the live bot)."""
    repo = SupabaseRepository(
        create_client(settings.supabase_url, settings.supabase_service_key)
    )
    async with (
        httpx.AsyncClient(timeout=settings.http_timeout_seconds) as http,
        httpx.AsyncClient(timeout=settings.http_timeout_seconds, http2=True) as amazon_http,
    ):
        registry = build_registry(settings, http, amazon_http, amazon_readings=repo)
        refresher = GuidePriceRefresher(
            registry, repo, utcnow, delay_seconds=settings.guide_price_delay_seconds
        )
        await refresher.run(
            ApiSource(
                id=0,
                type=refresher.type,
                identifier="guides",
                country=settings.default_country,
                config={},
                every_minutes=0,
                hashtags=[],
                last_run_at=None,
            )
        )
    print(GUIDE_PRICES_DONE_MESSAGE)
    return 0


REVALIDATE_BY_HAND_MESSAGE = "Sin WEB_REVALIDATE_URL/REVALIDATE_SECRET: revalida la web a mano."


async def check_deals(settings: Settings, dry_run: bool = False) -> int:
    """Ends Amazon deals whose price went up (and old ones). No Telegram: the server
    bot's ``ended_posts`` runner edits their posts."""
    async with (
        httpx.AsyncClient(timeout=settings.http_timeout_seconds) as http,
        httpx.AsyncClient(timeout=settings.http_timeout_seconds, http2=True) as amazon_http,
    ):
        repo = SupabaseRepository(
            create_client(settings.supabase_url, settings.supabase_service_key)
        )
        registry = build_registry(settings, http, amazon_http, amazon_readings=repo)
        revalidator = WebRevalidator(http, settings.web_revalidate_url, settings.revalidate_secret)
        summary = await DealChecker(
            registry,
            repo,
            delay_seconds=settings.guide_price_delay_seconds,
            limit=settings.check_deals_limit,
        ).run(dry_run)
        if summary.ended + summary.stale_ended > 0 and not dry_run:
            if settings.web_revalidate_url and settings.revalidate_secret:
                try:
                    await revalidator.revalidate()
                except RevalidateError as e:
                    print(f"{e}: revalida la web a mano.", file=sys.stderr)
            else:
                print(REVALIDATE_BY_HAND_MESSAGE)
        print(summary.format())
    return 0


def _has_creators(settings: Settings) -> bool:
    return bool(settings.amazon_creators_credential_id and settings.amazon_creators_credential_secret)


def _tagline_writer(settings: Settings, repo: Repository) -> TaglineWriter | None:
    """The writer of the one-line hook of each post; None without DeepSeek or with POST_TAGLINES=false."""
    if not settings.deepseek_api_key or not settings.post_taglines:
        return None
    # One short attempt: a post never waits for DeepSeek's retries.
    client = DeepSeekClient(
        httpx.AsyncClient(timeout=12.0),
        settings.deepseek_api_key,
        model=settings.deepseek_model,
        attempts=1,
    )
    return TaglineWriter(client, repo)


def web_links_site(settings: Settings) -> str | None:
    """The site Amazon posts link to while AMAZON_LINKS_TO_WEB is on; None sends them to Amazon."""
    return settings.site_url if settings.amazon_links_to_web else None


def _config_error_message(error: ValidationError) -> str:
    missing = [
        ".".join(str(part) for part in err["loc"]).upper()
        for err in error.errors()
        if err["type"] == "missing"
    ]
    invalid = [
        ".".join(str(part) for part in err["loc"]).upper()
        for err in error.errors()
        if err["type"] != "missing"
    ]
    lines = ["Error de configuración (revisa el fichero .env o las variables de entorno)."]
    if missing:
        lines.append("Faltan: " + ", ".join(missing))
    if invalid:
        lines.append("No válidos: " + ", ".join(invalid))
    return "\n".join(lines)


def configure_logging() -> None:
    logging.basicConfig(
        level=logging.INFO,
        stream=sys.stdout,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    # httpx logs every request URL at INFO, and some carry keys (the Awin data feed key, signed calls).
    logging.getLogger("httpx").setLevel(logging.WARNING)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="patobarato")
    parser.add_argument("command", choices=["login", "run", "backfill-images", "promos", "guide-prices", "check-deals", "amazon-api"])
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    configure_logging()

    try:
        settings = get_settings()
    except ValidationError as e:
        print(_config_error_message(e), file=sys.stderr)
        return EXIT_CONFIG_ERROR
    except SettingsError as e:
        print(
            "Error de configuración (revisa el fichero .env o las variables de entorno).\n"
            f"No válidos: {e}",
            file=sys.stderr,
        )
        return EXIT_CONFIG_ERROR

    if args.command == "login":
        return asyncio.run(login(settings))
    if args.command == "backfill-images":
        return asyncio.run(backfill(settings))
    if args.command == "promos":
        return asyncio.run(promos(settings))
    if args.command == "guide-prices":
        return asyncio.run(guide_prices(settings))
    if args.command == "amazon-api":
        return asyncio.run(amazon_api(settings))
    if args.command == "check-deals":
        return asyncio.run(check_deals(settings, dry_run=args.dry_run))
    try:
        return asyncio.run(run(settings))
    except KeyboardInterrupt:
        logger.info("Detenido")
        return 0
