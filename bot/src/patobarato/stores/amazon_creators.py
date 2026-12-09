"""Client of Amazon's Creators API (the Associates product API that replaced PA-API 5).

The web may only show Amazon prices and photos that come from this API. One call
reads up to ten ASINs: the price of the featured offer (the buy box), Amazon's
reference price and the main image. Credentials are created in Associates Central
(Credential ID, Credential Secret and a version that depends on the region).

Docs: https://affiliate-program.amazon.com/creatorsapi/docs/en-us/
"""

import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any
from urllib.parse import urlsplit

import httpx

logger = logging.getLogger("patobarato.amazon_creators")

API_URL = "https://creatorsapi.amazon/catalog/v1/getItems"
# Login with Amazon endpoint of each credential version (NA, EU and Far East).
TOKEN_URLS = {
    "3.1": "https://api.amazon.com/auth/o2/token",
    "3.2": "https://api.amazon.co.uk/auth/o2/token",
    "3.3": "https://api.amazon.co.jp/auth/o2/token",
}
SCOPE = "creatorsapi::default"
MAX_ITEMS = 10
# The token lasts an hour; it is renewed a little before so a request never carries an expired one.
TOKEN_MARGIN = timedelta(seconds=60)
RESOURCES = [
    "images.primary.large",
    "itemInfo.title",
    "offersV2.listings.price",
    "offersV2.listings.availability",
    "offersV2.listings.condition",
    "offersV2.listings.isBuyBoxWinner",
    "offersV2.listings.dealDetails",
]
DEAL_ACCESS_TYPES = {"ALL", "PRIME_EARLY_ACCESS", "PRIME_EXCLUSIVE"}
UNAVAILABLE = {"OUT_OF_STOCK", "UNAVAILABLE"}
_IMAGE_HOSTS = ("media-amazon.com", "images-amazon.com", "ssl-images-amazon.com")


class CreatorsApiError(Exception):
    """A failed call. The message never carries the credentials or the token."""


class CreatorsThrottled(CreatorsApiError):
    def __init__(self, retry_after: float | None) -> None:
        super().__init__("Creators API throttled the request (HTTP 429)")
        self.retry_after = retry_after


@dataclass(frozen=True)
class CreatorsItem:
    asin: str
    # None: no new, in-stock featured offer whose price may be shown.
    price: Decimal | None
    # Amazon's reference price (list price or similar), only when above `price`.
    previous_price: Decimal | None
    image_url: str | None
    availability: str | None
    title: str | None
    # A named promotion (lightning deal, limited-time deal): when it ends and who may buy at that price.
    # Both None for a plain price cut, and whenever there is no price to show.
    deal_ends_at: datetime | None = None
    deal_access: str | None = None


def _utcnow() -> datetime:
    from patobarato.core.pipeline import utcnow

    return utcnow()


def _amount(money: Any) -> Decimal | None:
    if not isinstance(money, dict) or money.get("amount") is None:
        return None
    try:
        value = Decimal(str(money["amount"]))
    except InvalidOperation:
        return None
    return value if value > 0 else None


def _time(value: Any) -> datetime | None:
    """A deal's end time: an ISO string (UTC when it carries no offset) or milliseconds since the epoch."""
    try:
        if isinstance(value, bool):
            return None
        if isinstance(value, (int, float)):
            return datetime.fromtimestamp(value / 1000, UTC)
        if isinstance(value, str):
            parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
            return (parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)).astimezone(UTC)
    except (ValueError, OverflowError, OSError):
        return None
    return None


def _amazon_image(url: Any) -> str | None:
    if not isinstance(url, str):
        return None
    parts = urlsplit(url)
    host = (parts.hostname or "").lower()
    if parts.scheme != "https" or not any(host == h or host.endswith("." + h) for h in _IMAGE_HOSTS):
        return None
    return url


def _dig(data: Any, *keys: str) -> Any:
    for key in keys:
        if not isinstance(data, dict):
            return None
        data = data.get(key)
    return data


def parse_item(raw: dict) -> CreatorsItem | None:
    asin = raw.get("asin")
    if not isinstance(asin, str) or not asin:
        return None
    listings = [x for x in (_dig(raw, "offersV2", "listings") or []) if isinstance(x, dict)]
    # The featured offer is the one a visitor sees on the product page; the API lists it first too.
    listing = next((x for x in listings if x.get("isBuyBoxWinner") is True), listings[0] if listings else None)
    price: Decimal | None = None
    previous: Decimal | None = None
    availability: str | None = None
    deal_ends_at: datetime | None = None
    deal_access: str | None = None
    if listing is not None:
        availability = _dig(listing, "availability", "type")
        shown = (
            _dig(listing, "condition", "value") == "New"
            and listing.get("violatesMAP") is not True
            and availability not in UNAVAILABLE
        )
        if shown:
            price = _amount(_dig(listing, "price", "money"))
        if price is not None:
            basis = _amount(_dig(listing, "price", "savingBasis", "money"))
            previous = basis if basis is not None and basis > price else None
            deal = listing.get("dealDetails")
            if isinstance(deal, dict):
                deal_ends_at = _time(deal.get("endTime"))
                access = deal.get("accessType")
                deal_access = access if access in DEAL_ACCESS_TYPES else None
    title = _dig(raw, "itemInfo", "title", "displayValue")
    return CreatorsItem(
        asin=asin,
        price=price,
        previous_price=previous,
        image_url=_amazon_image(_dig(raw, "images", "primary", "large", "url")),
        availability=availability if isinstance(availability, str) else None,
        title=title if isinstance(title, str) else None,
        deal_ends_at=deal_ends_at,
        deal_access=deal_access,
    )


def _error_text(response: httpx.Response) -> str:
    """Status plus the API's own error type and reason; nothing from the request."""
    try:
        body = response.json()
    except ValueError:
        body = {}
    if not isinstance(body, dict):
        body = {}
    parts = [str(body[k]) for k in ("type", "reason", "error") if isinstance(body.get(k), str)]
    return f"HTTP {response.status_code}" + (f" ({', '.join(parts)})" if parts else "")


class CreatorsApiClient:
    def __init__(
        self,
        http: httpx.AsyncClient,
        credential_id: str,
        credential_secret: str,
        partner_tag: str,
        version: str = "3.2",
        marketplace: str = "www.amazon.es",
        clock: Callable[[], datetime] = _utcnow,
    ) -> None:
        if version not in TOKEN_URLS:
            raise ValueError(
                f"Unknown Creators API credential version {version!r}: expected one of {', '.join(TOKEN_URLS)}"
            )
        self._http = http
        self._id = credential_id
        self._secret = credential_secret
        self._tag = partner_tag
        self._token_url = TOKEN_URLS[version]
        self._marketplace = marketplace
        self._clock = clock
        self._token: str | None = None
        self._token_expires: datetime | None = None

    async def _access_token(self) -> str:
        now = self._clock()
        if self._token is not None and self._token_expires is not None and now < self._token_expires:
            return self._token
        try:
            response = await self._http.post(
                self._token_url,
                json={
                    "grant_type": "client_credentials",
                    "client_id": self._id,
                    "client_secret": self._secret,
                    "scope": SCOPE,
                },
            )
        except httpx.HTTPError as error:
            raise CreatorsApiError(f"token request failed ({type(error).__name__})") from None
        if response.status_code != 200:
            raise CreatorsApiError(f"token request failed: {_error_text(response)}")
        try:
            body = response.json()
            token = body["access_token"]
            lifetime = float(body.get("expires_in", 3600))
        except (ValueError, KeyError, TypeError):
            raise CreatorsApiError("token request failed: unexpected answer") from None
        self._token = token
        self._token_expires = now + timedelta(seconds=lifetime) - TOKEN_MARGIN
        return token

    async def _post(self, asins: list[str]) -> httpx.Response:
        token = await self._access_token()
        try:
            return await self._http.post(
                API_URL,
                headers={"Authorization": f"Bearer {token}", "x-marketplace": self._marketplace},
                json={
                    "itemIds": asins,
                    "itemIdType": "ASIN",
                    "marketplace": self._marketplace,
                    "partnerTag": self._tag,
                    "resources": RESOURCES,
                },
            )
        except httpx.HTTPError as error:
            raise CreatorsApiError(f"getItems failed ({type(error).__name__})") from None

    async def get_items(self, asins: list[str]) -> dict[str, CreatorsItem]:
        """The items the API can serve, by ASIN; ASINs it does not know are simply absent."""
        if len(asins) > MAX_ITEMS:
            raise ValueError(f"getItems takes at most {MAX_ITEMS} ASINs, got {len(asins)}")
        if not asins:
            return {}
        response = await self._post(asins)
        if response.status_code == 401:
            # The token was revoked or expired early: one retry with a new one.
            self._token = None
            response = await self._post(asins)
        if response.status_code == 404:
            return {}
        if response.status_code == 429:
            retry_after: float | None = None
            try:
                value = response.json().get("retryAfterSeconds")
                retry_after = float(value) if value is not None else None
            except (ValueError, TypeError, AttributeError):
                pass
            raise CreatorsThrottled(retry_after)
        if response.status_code != 200:
            raise CreatorsApiError(f"getItems failed: {_error_text(response)}")
        try:
            raw_items = _dig(response.json(), "itemsResult", "items") or []
        except ValueError:
            raise CreatorsApiError("getItems failed: unexpected answer") from None
        items: dict[str, CreatorsItem] = {}
        for raw in raw_items:
            item = parse_item(raw) if isinstance(raw, dict) else None
            if item is not None:
                items[item.asin] = item
        return items
