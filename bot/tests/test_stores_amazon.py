import httpx
import pytest

from patobarato.stores.amazon import AmazonStore
from patobarato.stores.registry import StoreRegistry

URL = "https://www.amazon.es/dp/B09XS7JWHH"


@pytest.fixture
def amazon() -> AmazonStore:
    return AmazonStore("patobarato-21", None)


def test_identity(amazon):
    assert amazon.id == "amazon"
    assert amazon.name == "Amazon"


def test_matches(amazon):
    assert amazon.matches(URL)
    assert not amazon.matches("https://es.aliexpress.com/item/1.html")


def test_product_id(amazon):
    assert amazon.product_id(URL) == "B09XS7JWHH"
    assert amazon.product_id("https://www.amazon.es/") is None


def test_canonical_url(amazon):
    assert amazon.canonical_url("B09XS7JWHH", "ES") == URL


def test_canonical_for_defaults_to_product_id(amazon):
    assert amazon.canonical_for(f"{URL}?tag=x&ref=y", "ES") == URL


async def test_affiliate_url(amazon):
    assert await amazon.affiliate_url(URL, "B09XS7JWHH") == f"{URL}?tag=patobarato-21"


async def test_find_image_without_http_is_none(amazon):
    assert await amazon.find_image("B09XS7JWHH", URL) is None


async def test_find_image_none_when_no_finder_has_one():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(404)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        store = AmazonStore("patobarato-21", client)
        assert await store.find_image("B09XS7JWHH", URL) is None


async def test_find_image_uses_amazon_page():
    page = (
        '<img id="landingImage" '
        'data-old-hires="https://m.media-amazon.com/images/I/abc._AC_SL1500_.jpg">'
    )

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text=page)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        store = AmazonStore("patobarato-21", client)
        image = await store.find_image("B09XS7JWHH", URL)
    assert image is not None and image.startswith("https://m.media-amazon.com/images/I/abc")


def test_registry(amazon):
    registry = StoreRegistry([amazon])
    assert registry.store_for(URL) is amazon
    assert registry.store_for("https://example.com/x") is None
    assert registry.get("amazon") is amazon
    assert registry.get("nope") is None
    assert registry.ids == ["amazon"]


# --- fetch_price --------------------------------------------------------------------

from decimal import Decimal  # noqa: E402
from pathlib import Path  # noqa: E402

_FIXTURES = Path(__file__).parent / "fixtures"


def _serve(name: str):
    page = (_FIXTURES / name).read_text(encoding="utf-8")
    return httpx.AsyncClient(
        transport=httpx.MockTransport(lambda request: httpx.Response(200, text=page))
    )


async def test_amazon_store_fetch_price_returns_quote_with_image():
    async with _serve("amazon_price.html") as client:
        quote = await AmazonStore("patobarato-21", client).fetch_price("B09XS7JWHH", URL)
    assert quote is not None
    assert quote.price == Decimal("1234.56")
    assert quote.previous_price == Decimal("1499.00")
    assert quote.image_url == "https://m.media-amazon.com/images/I/71ESx2oXXVL._AC_SL500_.jpg"


async def test_amazon_store_fetch_price_captcha_is_none():
    async with _serve("amazon_captcha.html") as client:
        assert await AmazonStore("patobarato-21", client).fetch_price("B09XS7JWHH", URL) is None


async def test_amazon_store_fetch_price_without_buybox_or_http_is_none(amazon):
    async with _serve("amazon_no_price.html") as client:
        assert await AmazonStore("patobarato-21", client).fetch_price("B09XS7JWHH", URL) is None
    assert await amazon.fetch_price("B09XS7JWHH", URL) is None


async def test_fetch_price_no_buybox_log_includes_page_title(caplog):
    import logging

    async with _serve("amazon_no_price.html") as client:
        with caplog.at_level(logging.WARNING, logger="patobarato.amazon"):
            await AmazonStore("patobarato-21", client).fetch_price("B09XS7JWHH", URL)
    assert any("Producto agotado" in r.getMessage() for r in caplog.records)


async def test_amazon_store_last_failure():
    async with _serve("amazon_captcha.html") as client:
        store = AmazonStore("patobarato-21", client)
        assert await store.fetch_price("B09XS7JWHH", URL) is None
        assert store.last_failure == "captcha"
    async with _serve("amazon_no_price.html") as client:
        store = AmazonStore("patobarato-21", client)
        assert await store.fetch_price("B09XS7JWHH", URL) is None
        assert store.last_failure.startswith("no price in buy box (")
    async with _serve("amazon_price.html") as client:
        store = AmazonStore("patobarato-21", client)
        assert await store.fetch_price("B09XS7JWHH", URL) is not None
        assert store.last_failure is None


def test_last_failure_defaults_to_none(amazon):
    assert amazon.last_failure is None


async def test_unexpected_error_leaves_network_error_failure(monkeypatch):
    import patobarato.stores.amazon as amazon_module

    def boom(page):
        raise RuntimeError("parser exploded")

    monkeypatch.setattr(amazon_module, "extract_price", boom)
    async with _serve("amazon_price.html") as client:
        store = AmazonStore("patobarato-21", client)
        assert await store.fetch_price("B09XS7JWHH", URL) is None
    assert store.last_failure.startswith("network error")
    assert "RuntimeError" in store.last_failure


async def test_fetch_price_without_http_leaves_a_failure(amazon):
    assert await amazon.fetch_price("B09XS7JWHH", URL) is None
    assert amazon.last_failure is not None
    assert not amazon.last_failure.startswith("no price")


async def test_fetch_price_unsupported_country_leaves_a_failure(monkeypatch):
    monkeypatch.setattr("patobarato.sources.amazon_page.PRODUCT_PAGE_URLS", {})
    async with _serve("amazon_price.html") as client:
        store = AmazonStore("patobarato-21", client)
        assert await store.fetch_price("B09XS7JWHH", URL) is None
    assert store.last_failure == "unsupported country ES"


# --- Creators API first when a listing is asked for (price alerts, pasted links) ---


def _api_item(price="19.99", previous="29.99", title="Sony WH-1000XM5 auriculares"):
    from decimal import Decimal

    from patobarato.stores.amazon_creators import CreatorsItem

    return CreatorsItem(
        asin="B09XS7JWHH",
        price=Decimal(price) if price else None,
        previous_price=Decimal(previous) if previous else None,
        image_url="https://m.media-amazon.com/images/I/api.jpg",
        availability="IN_STOCK",
        title=title,
    )


class _ItemsApi:
    def __init__(self, item=None, error: Exception | None = None, delay: float = 0) -> None:
        self.item, self.error, self.delay = item, error, delay
        self.calls: list[list[str]] = []

    async def get_items(self, asins):
        import asyncio

        self.calls.append(list(asins))
        if self.delay:
            await asyncio.sleep(self.delay)
        if self.error:
            raise self.error
        return {self.item.asin: self.item} if self.item else {}


def _page_client(calls: list):
    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        return httpx.Response(503)

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


async def test_listing_comes_from_the_api_without_touching_the_page():
    from decimal import Decimal

    page_calls: list = []
    readings: list = []

    async def on_reading(asin, country, item):
        readings.append((asin, country, item))

    api = _ItemsApi(_api_item())
    store = AmazonStore("patobarato-21", _page_client(page_calls), api=api, on_reading=on_reading)
    quote = await store.fetch_listing("B09XS7JWHH", URL)
    assert (quote.price, quote.previous_price) == (Decimal("19.99"), Decimal("29.99"))
    assert quote.title == "Sony WH-1000XM5 auriculares"
    assert quote.image_url == "https://m.media-amazon.com/images/I/api.jpg"
    assert api.calls == [["B09XS7JWHH"]] and page_calls == []
    # The reading is handed over so the web can show it at once.
    assert readings == [("B09XS7JWHH", "ES", api.item)]


@pytest.mark.parametrize("api", [
    _ItemsApi(None),
    _ItemsApi(_api_item(price=None, previous=None)),
    _ItemsApi(error=RuntimeError("boom")),
    _ItemsApi(_api_item(), delay=5),
])
async def test_listing_falls_back_to_the_page_when_the_api_gives_no_price(api):
    page_calls: list = []
    store = AmazonStore("patobarato-21", _page_client(page_calls), api=api, api_timeout_seconds=0.01 if api.delay else 6)
    assert await store.fetch_listing("B09XS7JWHH", URL) is None
    assert page_calls, "the page is still tried"


async def test_a_failing_reading_callback_does_not_lose_the_quote():
    async def on_reading(asin, country, item):
        raise RuntimeError("db down")

    store = AmazonStore("patobarato-21", None, api=_ItemsApi(_api_item()), on_reading=on_reading)
    assert (await store.fetch_listing("B09XS7JWHH", URL)).title == "Sony WH-1000XM5 auriculares"


async def test_plain_price_checks_do_not_spend_api_requests():
    api = _ItemsApi(_api_item())
    store = AmazonStore("patobarato-21", None, api=api)
    assert await store.fetch_price("B09XS7JWHH", URL) is None
    assert api.calls == []


# --- Routine price checks read what the bot already stored from the API -----------


def _stored(price="21.50", previous="30.00", age_hours=1.0):
    from datetime import UTC, datetime, timedelta
    from decimal import Decimal

    from patobarato.models import AmazonApiReading

    now = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
    reading = AmazonApiReading(
        asin="B09XS7JWHH", country="ES",
        price=Decimal(price) if price else None,
        previous_price=Decimal(previous) if previous else None,
        image_url="https://m.media-amazon.com/images/I/api.jpg", availability="IN_STOCK",
        checked_at=now - timedelta(hours=age_hours),
    )

    class _Readings:
        def __init__(self):
            self.asked: list[tuple[str, str]] = []

        async def get_amazon_api_reading(self, asin, country):
            self.asked.append((asin, country))
            return reading

    return _Readings(), now


async def test_tracked_price_comes_from_the_stored_api_reading_without_any_request():
    from decimal import Decimal

    readings, now = _stored()
    page_calls: list = []
    api = _ItemsApi(_api_item())
    store = AmazonStore("patobarato-21", _page_client(page_calls), api=api, readings=readings, clock=lambda: now)
    quote = await store.fetch_tracked_price("B09XS7JWHH", URL)
    assert (quote.price, quote.previous_price) == (Decimal("21.50"), Decimal("30.00"))
    assert quote.image_url == "https://m.media-amazon.com/images/I/api.jpg"
    assert readings.asked == [("B09XS7JWHH", "ES")]
    assert page_calls == [] and api.calls == []
    assert store.last_failure is None


async def test_tracked_price_of_a_reading_without_offer_is_a_no_price_answer():
    readings, now = _stored(price=None, previous=None)
    page_calls: list = []
    store = AmazonStore("patobarato-21", _page_client(page_calls), readings=readings, clock=lambda: now)
    assert await store.fetch_tracked_price("B09XS7JWHH", URL) is None
    # check-deals treats a «no price…» reason as «page read, nothing to compare», not as a failure.
    assert store.last_failure.startswith("no price")
    assert page_calls == []


async def test_tracked_price_falls_back_to_the_page_without_a_recent_reading():
    for readings, now in (_stored(age_hours=7), (None, None)):
        page_calls: list = []
        kwargs = {"readings": readings, "clock": lambda: now} if readings else {}
        store = AmazonStore("patobarato-21", _page_client(page_calls), **kwargs)
        assert await store.fetch_tracked_price("B09XS7JWHH", URL) is None
        assert page_calls, "the page is read when there is no usable reading"
        assert not (store.last_failure or "").startswith("no price in the API")


async def test_tracked_price_survives_a_failing_readings_store():
    class _Broken:
        async def get_amazon_api_reading(self, asin, country):
            raise RuntimeError("db down")

    page_calls: list = []
    store = AmazonStore("patobarato-21", _page_client(page_calls), readings=_Broken())
    assert await store.fetch_tracked_price("B09XS7JWHH", URL) is None
    assert page_calls
