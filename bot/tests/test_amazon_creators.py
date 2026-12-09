import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import httpx
import pytest

from patobarato.stores.amazon_creators import (
    CreatorsApiClient,
    CreatorsApiError,
    CreatorsThrottled,
)

NOW = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
TOKEN_URL = "https://api.amazon.co.uk/auth/o2/token"
ITEMS_URL = "https://creatorsapi.amazon/catalog/v1/getItems"


def _listing(amount, basis=None, *, buy_box=True, condition="New", violates_map=False):
    price = {"money": {"amount": amount, "currency": "EUR", "displayAmount": f"{amount} €"}}
    if basis is not None:
        price["savingBasis"] = {"money": {"amount": basis, "currency": "EUR"}, "savingBasisType": "LIST_PRICE"}
    return {
        "price": price,
        "isBuyBoxWinner": buy_box,
        "condition": {"value": condition},
        "availability": {"type": "IN_STOCK", "message": "En stock"},
        "violatesMAP": violates_map,
    }


def _item(asin, listings=None, image="https://m.media-amazon.com/images/I/a._SL500_.jpg"):
    return {
        "asin": asin,
        "detailPageURL": f"https://www.amazon.es/dp/{asin}?tag=patobarato-21",
        "images": {"primary": {"large": {"url": image, "height": 500, "width": 500}}} if image else None,
        "itemInfo": {"title": {"displayValue": f"Producto {asin}"}},
        "offersV2": {"listings": listings} if listings is not None else None,
    }


class _Api:
    """Fake Login with Amazon + Creators API behind an httpx.MockTransport."""

    def __init__(self, items=None, errors=None):
        self.items = items or []
        self.errors = errors
        self.token_requests: list[dict] = []
        self.item_requests: list[httpx.Request] = []
        self.replies: list[httpx.Response] = []  # scripted getItems replies, used before the default
        self.tokens = 0

    def handler(self, request: httpx.Request) -> httpx.Response:
        if str(request.url) == TOKEN_URL:
            self.token_requests.append(json.loads(request.content))
            self.tokens += 1
            return httpx.Response(
                200,
                json={"access_token": f"Atc|token{self.tokens}", "token_type": "bearer", "expires_in": 3600},
            )
        assert str(request.url) == ITEMS_URL
        self.item_requests.append(request)
        if self.replies:
            return self.replies.pop(0)
        body = {"itemsResult": {"items": self.items}}
        if self.errors:
            body["errors"] = self.errors
        return httpx.Response(200, json=body)


def _client(api: _Api, clock=lambda: NOW, version="3.2") -> CreatorsApiClient:
    http = httpx.AsyncClient(transport=httpx.MockTransport(api.handler))
    return CreatorsApiClient(http, "cred-id", "cred-secret", "patobarato-21", version=version, clock=clock)


async def test_get_items_reads_price_reference_price_and_image_of_the_buy_box():
    api = _Api([_item("B0AAAAAAA1", [_listing(19.99, 29.99)])])
    items = await _client(api).get_items(["B0AAAAAAA1"])
    item = items["B0AAAAAAA1"]
    assert item.price == Decimal("19.99")
    assert item.previous_price == Decimal("29.99")
    assert item.image_url == "https://m.media-amazon.com/images/I/a._SL500_.jpg"
    assert item.availability == "IN_STOCK"
    assert item.title == "Producto B0AAAAAAA1"


async def test_requests_a_token_with_client_credentials_and_sends_it_with_the_marketplace():
    api = _Api([_item("B0AAAAAAA1", [_listing(10)])])
    await _client(api).get_items(["B0AAAAAAA1", "B0AAAAAAA2"])
    assert api.token_requests == [
        {
            "grant_type": "client_credentials",
            "client_id": "cred-id",
            "client_secret": "cred-secret",
            "scope": "creatorsapi::default",
        }
    ]
    request = api.item_requests[0]
    assert request.headers["authorization"] == "Bearer Atc|token1"
    assert request.headers["x-marketplace"] == "www.amazon.es"
    body = json.loads(request.content)
    assert body["itemIds"] == ["B0AAAAAAA1", "B0AAAAAAA2"]
    assert body["itemIdType"] == "ASIN"
    assert body["partnerTag"] == "patobarato-21"
    assert body["marketplace"] == "www.amazon.es"
    assert {"images.primary.large", "offersV2.listings.price", "offersV2.listings.isBuyBoxWinner"} <= set(
        body["resources"]
    )


async def test_token_is_reused_until_shortly_before_it_expires():
    api = _Api([_item("B0AAAAAAA1", [_listing(10)])])
    now = [NOW]
    client = _client(api, clock=lambda: now[0])
    await client.get_items(["B0AAAAAAA1"])
    now[0] = NOW + timedelta(minutes=50)
    await client.get_items(["B0AAAAAAA1"])
    assert api.tokens == 1
    now[0] = NOW + timedelta(minutes=59, seconds=30)
    await client.get_items(["B0AAAAAAA1"])
    assert api.tokens == 2


@pytest.mark.parametrize(
    ("version", "host"),
    [("3.1", "api.amazon.com"), ("3.2", "api.amazon.co.uk"), ("3.3", "api.amazon.co.jp")],
)
async def test_token_endpoint_depends_on_the_credential_version(version, host):
    seen: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request.url.host)
        if "auth" in request.url.path:
            return httpx.Response(200, json={"access_token": "t", "expires_in": 3600})
        return httpx.Response(200, json={"itemsResult": {"items": []}})

    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    await CreatorsApiClient(http, "i", "s", "tag-21", version=version, clock=lambda: NOW).get_items(["B0AAAAAAA1"])
    assert seen[0] == host


def test_unknown_credential_version_is_rejected():
    with pytest.raises(ValueError, match="version"):
        CreatorsApiClient(httpx.AsyncClient(), "i", "s", "tag-21", version="2.2")


async def test_prefers_the_buy_box_listing_and_ignores_a_reference_price_that_is_not_higher():
    api = _Api(
        [
            _item("B0AAAAAAA1", [_listing(30, buy_box=False), _listing(25, 25)]),
        ]
    )
    item = (await _client(api).get_items(["B0AAAAAAA1"]))["B0AAAAAAA1"]
    assert item.price == Decimal("25")
    assert item.previous_price is None


@pytest.mark.parametrize(
    "listings",
    [
        None,
        [],
        [_listing(10, condition="Used")],
        [_listing(10, violates_map=True)],
        [_listing(0)],
    ],
)
async def test_item_without_a_new_offer_to_show_has_no_price_but_keeps_its_image(listings):
    api = _Api([_item("B0AAAAAAA1", listings)])
    item = (await _client(api).get_items(["B0AAAAAAA1"]))["B0AAAAAAA1"]
    assert item.price is None
    assert item.previous_price is None
    assert item.image_url is not None


async def test_out_of_stock_listing_has_no_price():
    listing = _listing(10)
    listing["availability"] = {"type": "OUT_OF_STOCK"}
    api = _Api([_item("B0AAAAAAA1", [listing])])
    item = (await _client(api).get_items(["B0AAAAAAA1"]))["B0AAAAAAA1"]
    assert item.price is None
    assert item.availability == "OUT_OF_STOCK"


async def test_only_amazon_hosted_images_are_kept():
    api = _Api([_item("B0AAAAAAA1", [_listing(10)], image="https://evil.example/a.jpg")])
    item = (await _client(api).get_items(["B0AAAAAAA1"]))["B0AAAAAAA1"]
    assert item.image_url is None


async def test_items_the_api_cannot_serve_are_left_out():
    api = _Api(
        [_item("B0AAAAAAA1", [_listing(10)])],
        errors=[{"code": "ItemNotAccessible", "message": "The ItemId B0AAAAAAA2 is not accessible"}],
    )
    items = await _client(api).get_items(["B0AAAAAAA1", "B0AAAAAAA2"])
    assert set(items) == {"B0AAAAAAA1"}


async def test_no_item_found_is_an_empty_result():
    api = _Api()
    api.replies.append(httpx.Response(404, json={"type": "ResourceNotFoundException", "message": "No items"}))
    assert await _client(api).get_items(["B0AAAAAAA1"]) == {}


async def test_throttling_raises_with_the_wait_the_api_asks_for():
    api = _Api()
    api.replies.append(httpx.Response(429, json={"type": "ThrottleException", "retryAfterSeconds": 60}))
    with pytest.raises(CreatorsThrottled) as error:
        await _client(api).get_items(["B0AAAAAAA1"])
    assert error.value.retry_after == 60


async def test_expired_token_is_renewed_once():
    api = _Api([_item("B0AAAAAAA1", [_listing(10)])])
    api.replies.append(httpx.Response(401, json={"type": "UnauthorizedException", "reason": "TokenExpired"}))
    items = await _client(api).get_items(["B0AAAAAAA1"])
    assert "B0AAAAAAA1" in items
    assert api.tokens == 2
    assert api.item_requests[1].headers["authorization"] == "Bearer Atc|token2"


async def test_errors_name_the_reason_and_never_the_credentials_or_the_token():
    api = _Api()
    api.replies.append(
        httpx.Response(403, json={"type": "AccessDeniedException", "reason": "AssociateNotEligible", "message": "no"})
    )
    with pytest.raises(CreatorsApiError) as error:
        await _client(api).get_items(["B0AAAAAAA1"])
    text = str(error.value)
    assert "403" in text and "AssociateNotEligible" in text
    assert "cred-secret" not in text and "Atc|" not in text


async def test_failed_token_request_does_not_leak_the_secret():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, json={"error": "invalid_client", "error_description": "bad cred-secret"})

    http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    client = CreatorsApiClient(http, "cred-id", "cred-secret", "tag-21", clock=lambda: NOW)
    with pytest.raises(CreatorsApiError) as error:
        await client.get_items(["B0AAAAAAA1"])
    assert "invalid_client" in str(error.value)
    assert "cred-secret" not in str(error.value)


async def test_more_than_ten_items_per_request_is_a_programming_error():
    with pytest.raises(ValueError):
        await _client(_Api()).get_items([f"B0AAAAAA{i:02d}" for i in range(11)])
    assert await _client(_Api()).get_items([]) == {}


# --- dealDetails: when a named promotion ends and who it is for -------------------


def _deal_listing(end="2026-12-07T22:59:00Z", access="ALL", **kw):
    listing = _listing(19.99, 29.99, **kw)
    listing["dealDetails"] = {"accessType": access, "badge": "Oferta flash", "endTime": end, "percentClaimed": 38}
    return listing


async def test_asks_for_deal_details_and_reads_the_end_time_and_access():
    api = _Api([_item("B0AAAAAAA1", [_deal_listing(access="PRIME_EXCLUSIVE")])])
    item = (await _client(api).get_items(["B0AAAAAAA1"]))["B0AAAAAAA1"]
    assert "offersV2.listings.dealDetails" in json.loads(api.item_requests[0].content)["resources"]
    assert item.deal_ends_at == datetime(2026, 12, 7, 22, 59, tzinfo=UTC)
    assert item.deal_access == "PRIME_EXCLUSIVE"


@pytest.mark.parametrize(
    ("end", "expected"),
    [
        ("2026-12-07T23:59:00+01:00", datetime(2026, 12, 7, 22, 59, tzinfo=UTC)),
        ("2026-12-07T22:59:00.000Z", datetime(2026, 12, 7, 22, 59, tzinfo=UTC)),
        ("2026-12-07T22:59:00", datetime(2026, 12, 7, 22, 59, tzinfo=UTC)),  # the docs say UTC
        (1796684340000, datetime(2026, 12, 7, 22, 59, tzinfo=UTC)),
        ("pronto", None),
        (None, None),
    ],
)
async def test_end_time_formats(end, expected):
    api = _Api([_item("B0AAAAAAA1", [_deal_listing(end=end)])])
    item = (await _client(api).get_items(["B0AAAAAAA1"]))["B0AAAAAAA1"]
    assert item.deal_ends_at == expected


async def test_no_deal_data_without_deal_details_or_without_a_price_to_show():
    plain = _Api([_item("B0AAAAAAA1", [_listing(10)])])
    item = (await _client(plain).get_items(["B0AAAAAAA1"]))["B0AAAAAAA1"]
    assert (item.deal_ends_at, item.deal_access) == (None, None)
    used = _Api([_item("B0AAAAAAA1", [_deal_listing(condition="Used")])])
    item = (await _client(used).get_items(["B0AAAAAAA1"]))["B0AAAAAAA1"]
    assert (item.price, item.deal_ends_at, item.deal_access) == (None, None, None)
    odd = _Api([_item("B0AAAAAAA1", [_deal_listing(access="SOMETHING_NEW")])])
    assert (await _client(odd).get_items(["B0AAAAAAA1"]))["B0AAAAAAA1"].deal_access is None
