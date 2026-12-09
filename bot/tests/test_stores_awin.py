import logging

import httpx
import pytest

from patobarato.stores.awin import AWIN_HOSTS, AWIN_NAMES, AwinStore, awin_store

URL = "https://www.pccomponentes.com/ninja-af300-freidora-de-aire"


def make(merchant_id=None, publisher_id=None, http=None) -> AwinStore:
    return awin_store("pccomponentes", merchant_id, publisher_id, http)


def test_constants():
    assert AWIN_HOSTS == {
        "pccomponentes": ["pccomponentes.com"],
        "mediamarkt": ["mediamarkt.es"],
        "elcorteingles": ["elcorteingles.es"],
        "neumaticos": ["neumaticos.es"],
        "mibro": ["es.mibrofit.com"],
    }
    assert set(AWIN_NAMES) == set(AWIN_HOSTS)


def test_identity():
    s = make()
    assert (s.id, s.name, s.country) == ("pccomponentes", AWIN_NAMES["pccomponentes"], "ES")


def test_matches():
    s = make()
    assert s.matches("https://pccomponentes.com/x")
    assert s.matches(URL)
    assert not s.matches("https://www.mediamarkt.es/x")
    assert not s.matches("https://notpccomponentes.com/x")


def test_product_id():
    s = make()
    assert s.product_id(URL + "?utm_source=x") == "ninja-af300-freidora-de-aire"
    assert s.product_id(URL + "/") == "ninja-af300-freidora-de-aire"
    assert s.product_id("https://www.mediamarkt.es/es/product/_tv-123.html") == "_tv-123"
    assert s.product_id("https://www.pccomponentes.com/") is None


def test_product_id_is_percent_decoded():
    s = make()
    assert s.product_id("https://www.pccomponentes.com/camiseta-ni%C3%B1o") == "camiseta-niño"
    assert s.canonical_url("camiseta-niño", "ES") == "https://pccomponentes.com/camiseta-ni%C3%B1o"


def test_canonical_for_strips_tracking():
    s = make()
    url = URL + "/?a=1&utm_source=x&awc=9&b=2&gclid=g&fbclid=f&utm_medium=m#frag"
    assert s.canonical_for(url, "ES") == URL + "?a=1&b=2"
    assert s.canonical_for("https://www.pccomponentes.com/?utm_x=1", "ES") == "https://www.pccomponentes.com/"


def test_canonical_url_last_resort():
    assert make().canonical_url("abc", "ES") == "https://pccomponentes.com/abc"


async def test_affiliate_url():
    s = make(1234, "5678")
    assert await s.affiliate_url(URL, "p") == (
        "https://www.awin1.com/cread.php?awinmid=1234&awinaffid=5678"
        "&ued=https%3A%2F%2Fwww.pccomponentes.com%2Fninja-af300-freidora-de-aire"
    )


async def test_affiliate_missing_returns_none_and_warns_once(caplog):
    s = make(None, "5678")
    with caplog.at_level(logging.WARNING):
        assert await s.affiliate_url(URL, "p") is None
        assert await s.affiliate_url(URL, "p") is None
    msgs = [r.getMessage() for r in caplog.records if "affiliate=missing" in r.getMessage()]
    assert len(msgs) == 1 and "store=pccomponentes" in msgs[0]


async def test_find_image():
    http = httpx.AsyncClient(
        transport=httpx.MockTransport(
            lambda r: httpx.Response(200, text='<meta property="og:image" content="https://i.example/a.jpg">')
        )
    )
    assert await make(http=http).find_image("p", URL) == "https://i.example/a.jpg"
    assert await make(http=None).find_image("p", URL) is None


async def test_awin_store_fetch_price():
    from decimal import Decimal
    from pathlib import Path

    text = (Path(__file__).parent / "fixtures" / "pccomponentes_product.html").read_text(encoding="utf-8")
    http = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(200, text=text)))
    quote = await make(http=http).fetch_price("ninja-af300-freidora-de-aire", URL)
    assert quote is not None
    assert (quote.price, quote.previous_price, quote.currency) == (Decimal("89.99"), None, "EUR")
    assert quote.image_url == "https://img.pccomponentes.com/articles/ninja-af300.jpg"


async def test_awin_store_fetch_price_http_error_is_none(caplog):
    http = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(503)))
    with caplog.at_level(logging.WARNING):
        assert await make(http=http).fetch_price("x", URL) is None
    assert URL not in caplog.text
    assert "HTTP 503" in caplog.text


async def test_awin_store_fetch_price_without_http_or_price_is_none():
    assert await make().fetch_price("x", URL) is None
    http = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(200, text="<head></head>")))
    assert await make(http=http).fetch_price("x", URL) is None


async def test_awin_store_fetch_price_rejects_non_eur(caplog):
    text = (
        '<script type="application/ld+json">{"@type":"Product","offers":'
        '{"price":"89.99","priceCurrency":"USD"}}</script>'
    )
    http = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(200, text=text)))
    with caplog.at_level(logging.WARNING):
        assert await make(http=http).fetch_price("x", URL) is None
    assert "USD" in caplog.text


@pytest.mark.parametrize(
    "url",
    [
        "https://www.elcorteingles.es/search-nwx/1?s=8428076001158",
        "https://www.elcorteingles.es/search/?s=lavadora",
        "https://www.mediamarkt.es/es/search.html?query=tv",
        "https://www.pccomponentes.com/buscar/?query=ssd",
        "https://www.pccomponentes.com/busqueda/ssd",
        "https://www.mediamarkt.es/es/search-results/tv",
        "https://www.elcorteingles.es/s/lavadora",
        "https://www.elcorteingles.es/SEARCH-NWX/abc",
        "https://www.elcorteingles.es/electrodomesticos/12/",
        "https://www.elcorteingles.es/7",
    ],
)
def test_search_and_listing_pages_are_not_products(url):
    s = awin_store("elcorteingles", None, None, None)
    assert s.product_id(url) is None


def test_real_eci_product_url_keeps_working():
    s = awin_store("elcorteingles", None, None, None)
    url = "https://www.elcorteingles.es/electrodomesticos/A47512345-lavadora-x/"
    assert s.product_id(url) == "A47512345-lavadora-x"
    assert s.product_id("https://www.elcorteingles.es/moda/1234/") == "1234"


async def test_mibro_is_a_known_awin_merchant_on_its_spanish_shop():
    from patobarato.stores.awin import awin_store

    store = awin_store("mibro", 131533, "3145511", None)
    url = "https://es.mibrofit.com/products/mibro-watch-gs-pro?utm_source=x"
    assert store.name == "Mibro"
    assert store.matches(url)
    assert not store.matches("https://www.mibrofit.com/products/mibro-watch-gs-pro")
    assert store.product_id(url) == "mibro-watch-gs-pro"
    canonical = store.canonical_for(url, "ES")
    assert canonical == "https://es.mibrofit.com/products/mibro-watch-gs-pro"
    assert await store.affiliate_url(canonical, "mibro-watch-gs-pro") == (
        "https://www.awin1.com/cread.php?awinmid=131533&awinaffid=3145511"
        "&ued=https%3A%2F%2Fes.mibrofit.com%2Fproducts%2Fmibro-watch-gs-pro"
    )


def test_registry_accepts_mibro_from_the_merchants_setting(caplog):
    import httpx

    from patobarato.config import Settings
    from patobarato.stores.registry import build_registry

    settings = Settings(
        _env_file=None, telegram_api_id=1, telegram_api_hash="h", telegram_bot_token="t",
        supabase_url="https://x.supabase.co", supabase_service_key="k", awin_publisher_id="3145511",
        awin_merchants={"mibro": 131533},
    )
    http = httpx.AsyncClient()
    registry = build_registry(settings, http, http)
    assert "mibro" in registry.ids
    assert "unknown Awin merchant" not in caplog.text
