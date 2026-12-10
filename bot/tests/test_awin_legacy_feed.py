import gzip
import logging
from decimal import Decimal

import httpx
import pytest

from patobarato.sources.awin_source import LEGACY_COLUMNS, AwinClient, AwinFeedError

HEADER = ",".join(LEGACY_COLUMNS)
KEY = "secretfeedkey"


def _row(**values) -> str:
    base = {
        "aw_product_id": "111",
        "product_name": "Michelin Primacy 4 205/55 R16 91V",
        "brand_name": "Michelin",
        "ean": "3528700000000",
        "merchant_category": "Neumáticos de verano",
        "search_price": "89.90",
        "currency": "EUR",
        "merchant_deep_link": "https://www.neumaticos.es/neumaticos/michelin-205-55-16-primacy_4/123",
        "aw_deep_link": "https://www.awin1.com/pclick.php?p=111&a=1&m=11552",
        "merchant_image_url": "https://img.example/1.jpg",
    }
    base.update(values)
    return ",".join('"' + str(base.get(c, "")).replace('"', '""') + '"' for c in LEGACY_COLUMNS)


def _client(handler, key=KEY) -> AwinClient:
    return AwinClient(httpx.AsyncClient(transport=httpx.MockTransport(handler)), "42", "token", datafeed_key=key)


def _body(data: bytes) -> httpx.Response:
    # A real streamed body: the client reads the raw bytes as they arrive.
    return httpx.Response(200, stream=httpx.ByteStream(data))


def _gz(*lines: str) -> httpx.Response:
    return _body(gzip.compress(("\n".join(lines) + "\n").encode()))


async def _all(client, feed_id=22139, language="es"):
    return [p async for p in client.download_legacy_feed(feed_id, language)]


async def test_legacy_feed_maps_a_product_and_asks_for_the_feed_by_id():
    seen = []

    def handler(request):
        seen.append(str(request.url))
        return _gz(HEADER, _row())

    [p] = await _all(_client(handler))
    assert (p.external_id, p.title, p.brand, p.gtin) == ("111", "Michelin Primacy 4 205/55 R16 91V", "Michelin", "3528700000000")
    assert (p.price, p.sale_price, p.in_stock) == (Decimal("89.90"), None, True)
    assert p.category == "Neumáticos de verano"
    assert p.url.startswith("https://www.neumaticos.es/") and p.affiliate_url.startswith("https://www.awin1.com/")
    assert p.image_url == "https://img.example/1.jpg"
    assert seen[0].startswith(
        f"https://productdata.awin.com/datafeed/download/apikey/{KEY}/fid/22139/format/csv/language/es/"
    )
    assert "compression/gzip" in seen[0] and "search_price" in seen[0]


async def test_legacy_feed_previous_price_only_from_the_old_price_column():
    products = await _all(
        _client(
            lambda r: _gz(
                HEADER,
                _row(aw_product_id="1", product_price_old="120.00"),
                _row(aw_product_id="2", rrp_price="150.00"),
                _row(aw_product_id="3", product_price_old="50.00"),
            )
        )
    )
    # price is the regular price and sale_price the current one, as in the new-format feed.
    assert [(p.price, p.sale_price) for p in products] == [
        (Decimal("120.00"), Decimal("89.90")),
        (Decimal("89.90"), None),  # a recommended price is not a previous price
        (Decimal("89.90"), None),
    ]


async def test_legacy_feed_stock():
    products = await _all(
        _client(
            lambda r: _gz(
                HEADER,
                _row(aw_product_id="1", in_stock="0"),
                _row(aw_product_id="2", stock_status="Out of stock"),
                _row(aw_product_id="3", in_stock="1", stock_status="in stock"),
                _row(aw_product_id="4"),
            )
        )
    )
    assert [p.in_stock for p in products] == [False, False, True, True]


async def test_legacy_feed_drops_unusable_rows_and_keeps_quoted_newlines_together():
    products = await _all(
        _client(
            lambda r: _gz(
                HEADER,
                _row(aw_product_id="1", search_price=""),
                _row(aw_product_id="2", currency="GBP"),
                _row(aw_product_id="3", merchant_deep_link=""),
                _row(aw_product_id="", product_name="x"),
                _row(aw_product_id="5", product_name='Rueda "sport"\ncon salto, y coma'),
            )
        )
    )
    assert [(p.external_id, p.title) for p in products] == [("5", 'Rueda "sport"\ncon salto, y coma')]


async def test_legacy_feed_tolerates_missing_optional_columns_and_any_order():
    header = "search_price,aw_deep_link,merchant_deep_link,aw_product_id,product_name"
    line = "10.00,https://www.awin1.com/x,https://www.neumaticos.es/p,9,Rueda"
    [p] = await _all(_client(lambda r: _gz(header, line)))
    assert (p.external_id, p.price, p.title, p.brand, p.in_stock) == ("9", Decimal("10.00"), "Rueda", None, True)


@pytest.mark.parametrize(
    ("response", "message"),
    [
        (httpx.Response(403), "HTTP 403"),
        (_body(b"<html>Invalid API key</html>"), "not a gzip file"),
        (_body(gzip.compress(b"Error: unknown feed\n")), "unexpected columns"),
        (_body(gzip.compress(b"")), "empty feed"),
    ],
)
async def test_legacy_feed_errors_never_show_the_key(response, message, caplog):
    with caplog.at_level(logging.DEBUG, logger="patobarato"), pytest.raises(AwinFeedError) as exc:
        await _all(_client(lambda r: response))
    assert str(exc.value) == message
    assert KEY not in caplog.text and KEY not in str(exc.value)


async def test_legacy_feed_network_error_hides_the_url(caplog):
    def handler(request):
        raise httpx.ConnectError(f"cannot reach {request.url}")

    with caplog.at_level(logging.DEBUG, logger="patobarato"), pytest.raises(AwinFeedError) as exc:
        await _all(_client(handler))
    assert str(exc.value) == "ConnectError"
    assert KEY not in caplog.text


async def test_legacy_feed_truncated_download_is_an_error():
    data = gzip.compress((HEADER + "\n" + _row() + "\n").encode())
    with pytest.raises(AwinFeedError) as exc:
        await _all(_client(lambda r: _body(data[: len(data) - 12])))
    assert str(exc.value) == "truncated"


async def test_legacy_feed_needs_the_datafeed_key():
    with pytest.raises(AwinFeedError) as exc:
        await _all(_client(lambda r: _gz(HEADER), key=None))
    assert "AWIN_DATAFEED_KEY" in str(exc.value)


async def test_legacy_feed_stops_at_the_line_cap(monkeypatch):
    monkeypatch.setattr("patobarato.sources.awin_source.MAX_FEED_LINES", 2)
    with pytest.raises(AwinFeedError) as exc:
        await _all(_client(lambda r: _gz(HEADER, *[_row(aw_product_id=str(i)) for i in range(5)])))
    assert str(exc.value) == "truncated"


async def test_legacy_feed_survives_any_chunk_boundary():
    class _Drip(httpx.AsyncByteStream):
        def __init__(self, data: bytes) -> None:
            self._data = data

        async def __aiter__(self):
            for i in range(0, len(self._data), 7):
                yield self._data[i : i + 7]

    rows = [_row(aw_product_id=str(i), product_name=f"Neumático ñ «{i}»\nlínea, dos") for i in range(300)]
    data = gzip.compress(("\r\n".join([HEADER, *rows]) + "\r\n").encode())
    products = await _all(_client(lambda r: httpx.Response(200, stream=_Drip(data))))
    assert [p.external_id for p in products] == [str(i) for i in range(300)]
    assert products[299].title == "Neumático ñ «299»\nlínea, dos"
