from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from typing import Literal


class OfferStatus(StrEnum):
    PENDING = "pending"
    PUBLISHED = "published"
    PUBLISHED_WEB = "published_web"
    SKIPPED_DUPLICATE = "skipped_duplicate"
    SKIPPED_NO_PRICE = "skipped_no_price"
    SKIPPED_STALE = "skipped_stale"
    SKIPPED_NO_AFFILIATE = "skipped_no_affiliate"
    SKIPPED_MISMATCH = "skipped_mismatch"
    PUBLISH_FAILED = "publish_failed"


PublicationChannel = Literal["telegram", "web"]


class PublicationStatus(StrEnum):
    ACTIVE = "active"
    ENDED = "ended"
    DRAFT = "draft"


@dataclass(frozen=True)
class SourceMessage:
    source_id: int
    message_id: int
    text: str
    urls: list[str]
    hashtags: list[str]
    received_at: datetime
    preview_photo: Callable[[], Awaitable[bytes | None]] | None = None
    preview_url: str | None = None
    # The photo attached to the message itself (channels that post a photo + caption).
    attached_photo: Callable[[], Awaitable[bytes | None]] | None = None


@dataclass(frozen=True)
class ParsedOffer:
    asin: str  # product id within its store
    country: str
    store: str
    title: str
    price: Decimal | None
    previous_price: Decimal | None
    coupon: str | None
    hashtags: list[str]
    canonical_url: str
    product_url: str
    image_url: str | None = None
    affiliate_url: str | None = None
    # The price came from the store's API and coupons in the message still lower it.
    price_before_coupon: bool = False
    # One line for the post, under the title: what the product is for.
    tagline: str | None = None
    # When the store's promotion ends and whether it is for Prime members only (Amazon's API).
    deal_ends_at: datetime | None = None
    prime_only: bool = False


@dataclass(frozen=True)
class Source:
    id: int
    identifier: str
    country: str


@dataclass(frozen=True)
class LastPublication:
    published_price: Decimal
    published_at: datetime
    status: PublicationStatus


@dataclass(frozen=True)
class DealToCheck:
    publication_id: int
    product_id: int
    asin: str
    url: str
    published_price: Decimal


@dataclass(frozen=True)
class AdminJob:
    id: int
    type: str
    payload: dict


@dataclass(frozen=True)
class PostData:
    publication_id: int
    offer_id: int
    product_id: int
    status: PublicationStatus
    chat_id: int | None
    message_id: int | None
    title: str
    price: Decimal
    previous_price: Decimal | None
    coupon: str | None
    hashtags: list[str]
    price_before_coupon: bool
    affiliate_url: str
    store: str
    country: str
    image_url: str | None
    # When the post went out (None for a draft): the price time an ended post keeps.
    published_at: datetime | None = None
    # Product id within its store and its fixed URL slug: the post's link to the deal page on the web.
    asin: str = ""
    slug: str | None = None
    # One line under the title saying what the product is for (written once by DeepSeek); None without one.
    tagline: str | None = None


@dataclass(frozen=True)
class ApiSource:
    id: int
    type: str
    identifier: str
    country: str
    config: dict
    every_minutes: int
    hashtags: list[str]
    last_run_at: datetime | None


@dataclass(frozen=True)
class CouponUpsert:
    source_id: int
    external_id: str
    store: str
    code: str
    title: str
    conditions: str | None
    url: str
    starts_at: datetime | None
    expires_at: datetime | None
    # Structured value, when the source gives one (the web shows "−7 € en 40 €" and the final price).
    discount_amount: Decimal | None = None
    discount_pct: Decimal | None = None
    min_purchase: Decimal | None = None


@dataclass(frozen=True)
class PriceQuote:
    price: Decimal
    previous_price: Decimal | None
    currency: str = "EUR"
    image_url: str | None = None
    # The store's own product title, when it reports one (checked against the message's).
    title: str | None = None


@dataclass(frozen=True)
class PublicationProduct:
    """The product behind a publication, for the texts DeepSeek writes on a draft."""

    product_id: int
    title: str
    description_manual: bool


@dataclass(frozen=True)
class ProductEnrichState:
    """What DeepSeek has already written about a product (so nothing is asked for twice)."""

    description: str | None
    has_facets: bool
    tagline: str | None


@dataclass(frozen=True)
class ProductForFacets:
    """A described product still without brand, type and buying notes (``product_facets`` runner)."""

    id: int
    title: str
    description: str | None
    attempts: int


@dataclass(frozen=True)
class ProductToEnrich:
    """A product shown on the web that still has no description (``product_enrich`` runner)."""

    id: int
    title: str
    attempts: int


@dataclass(frozen=True)
class GuideProduct:
    store: str
    external_id: str
    url: str
    name: str
    image_url: str | None


@dataclass(frozen=True)
class GuideItemToMatch:
    """A guide item that still has no product of the store being matched (e.g. AliExpress)."""

    item_id: int
    name: str


@dataclass(frozen=True)
class GuideStoreLink:
    """One store of a guide item, to check that its listing still exists (``guide_links`` runner)."""

    id: int
    item_id: int
    name: str
    external_id: str
    # Consecutive checks in which the store's API did not serve the listing.
    misses: int
    # The last price the bot read for it; None when the API never priced this listing.
    last_price: Decimal | None


@dataclass(frozen=True)
class GuideToAnnounce:
    """A published guide not yet announced in the Telegram channel."""

    id: int
    slug: str
    title: str
    subtitle: str | None


@dataclass(frozen=True)
class EventRef:
    """An event with an AliExpress campaign configured (``events``)."""

    id: int
    slug: str
    aliexpress_promo: str


@dataclass(frozen=True)
class EventPromoRow:
    """One promo product of an event (``event_promos``)."""

    external_id: str
    title: str
    price: Decimal
    original_price: Decimal | None
    image_url: str | None
    affiliate_url: str
    position: int
    currency: str = "EUR"


@dataclass(frozen=True)
class AwinFeedProduct:
    external_id: str
    title: str
    description: str | None
    brand: str | None
    gtin: str | None
    category: str | None
    price: Decimal
    sale_price: Decimal | None
    in_stock: bool
    image_url: str | None
    url: str
    affiliate_url: str


@dataclass(frozen=True)
class CatalogRow:
    """One store-catalogue product (``catalog_products``)."""

    store: str
    external_id: str
    title: str
    description: str | None
    brand: str | None
    gtin: str | None
    category: str | None
    price: Decimal
    sale_price: Decimal | None
    currency: str
    in_stock: bool
    image_url: str | None
    url: str
    affiliate_url: str
    feed_updated_at: datetime | None
    updated_at: datetime | None = None


@dataclass(frozen=True)
class TrackedProduct:
    """A product in a user's price-alert list (@patobaratobot)."""

    alert_id: int
    product_id: int
    store: str
    asin: str
    title: str
    slug: str | None
    # Last price read; None until the first check.
    price: Decimal | None
    # None while the price has never been read.
    baseline_price: Decimal | None


@dataclass(frozen=True)
class ProductToCheck:
    """A tracked product whose price is due for a new reading."""

    product_id: int
    store: str
    asin: str
    country: str
    url: str
    title: str
    slug: str | None
    # Kept on every price update (product_prices rewrites the column).
    affiliate_url: str | None
    # The product was added without its real title (the store page could not be read).
    needs_title: bool = False


@dataclass(frozen=True)
class AlertToNotify:
    """A user following a product, with the price a drop is measured against."""

    alert_id: int
    telegram_id: int
    chat_id: int
    # None while the price has never been read: the first reading sets it, with no notice.
    baseline_price: Decimal | None


@dataclass(frozen=True)
class AmazonApiReading:
    """What Amazon's API (Creators API) said about a product: the only Amazon data the web shows."""

    asin: str
    country: str
    # None: the API serves no offer whose price may be shown, or does not serve the product at all.
    price: Decimal | None
    previous_price: Decimal | None
    image_url: str | None
    availability: str | None
    checked_at: datetime
    # A named promotion (lightning or limited-time deal): when it ends and who it is for
    # (ALL, PRIME_EARLY_ACCESS, PRIME_EXCLUSIVE). None for a plain price cut.
    deal_ends_at: datetime | None = None
    deal_access: str | None = None
