"""Amazon adapter: wraps the ASIN/affiliate helpers and the image finders."""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from typing import Protocol

import httpx

from patobarato.parsing.links import (
    asin_from_url,
    build_affiliate_url,
    canonical_url,
    country_from_url,
    is_amazon_url,
)
from patobarato.models import AmazonApiReading, PriceQuote
from patobarato.sources.amazon_page import (
    AmazonImageFinder,
    AmazonPageFetcher,
    ChainImageFinder,
    PrecioRealImageFinder,
    extract_image_url,
    _page_title,
    extract_price,
    extract_title,
    resize_image_url,
)
from patobarato.stores.amazon_creators import CreatorsItem
from patobarato.stores.base import BaseStore

logger = logging.getLogger("patobarato.amazon")

DEFAULT_COUNTRY = "ES"
# The Creators API credentials are for amazon.es.
API_COUNTRY = "ES"
API_TIMEOUT_SECONDS = 6.0


class ItemsApi(Protocol):
    async def get_items(self, asins: list[str]) -> dict[str, CreatorsItem]: ...


ReadingSink = Callable[[str, str, CreatorsItem | None], Awaitable[None]]

# The amazon_api runner reads every tracked product each 4 hours; a reading older than this means the
# runner is not keeping up (or the product is not in its list) and the page is read instead.
TRACKED_READING_MAX_AGE = timedelta(hours=6)
NO_API_PRICE = "no price in the API reading"


class ReadingSource(Protocol):
    async def get_amazon_api_reading(self, asin: str, country: str) -> AmazonApiReading | None: ...


class AmazonStore(BaseStore):
    id = "amazon"
    name = "Amazon"

    def __init__(
        self,
        affiliate_tag: str,
        http: httpx.AsyncClient | None,
        *,
        api: ItemsApi | None = None,
        on_reading: ReadingSink | None = None,
        api_timeout_seconds: float = API_TIMEOUT_SECONDS,
        readings: ReadingSource | None = None,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        """``api``: the Creators API client; a listing is asked there first. ``on_reading`` receives
        what it answered (the web shows Amazon's price and photo only from those readings)."""
        self._tag = affiliate_tag
        self._api = api
        self._on_reading = on_reading
        self._api_timeout = api_timeout_seconds
        self._readings = readings
        self._clock = clock
        self._reading_failure: str | None = None
        self._images = (
            ChainImageFinder([AmazonImageFinder(http), PrecioRealImageFinder(http)])
            if http is not None
            else None
        )
        self._prices = AmazonPageFetcher(http, "price") if http is not None else None
        self._no_http_failure: str | None = None

    def matches(self, url: str) -> bool:
        return is_amazon_url(url)

    def product_id(self, url: str) -> str | None:
        return asin_from_url(url)

    def canonical_url(self, product_id: str, country: str) -> str:
        return canonical_url(product_id, country)

    async def affiliate_url(self, canonical_url: str, product_id: str) -> str:
        country = country_from_url(canonical_url) or DEFAULT_COUNTRY
        return build_affiliate_url(product_id, country, self._tag)

    async def find_image(self, product_id: str, canonical_url: str) -> str | None:
        if self._images is None:
            return None
        country = country_from_url(canonical_url) or DEFAULT_COUNTRY
        return await self._images.find(product_id, country)

    @property
    def last_failure(self) -> str | None:
        if self._reading_failure is not None:
            return self._reading_failure
        return self._prices.last_failure if self._prices else self._no_http_failure

    async def fetch_tracked_price(self, product_id: str, canonical_url: str) -> PriceQuote | None:
        """The price of a product the bot keeps track of (active deals, guides, price alerts).

        Those are the products the amazon_api runner reads from Amazon's API every few hours, so the stored
        reading answers without any request: no page to read, no captcha, no API quota. Without a recent
        reading the page is read as before. Never for a deal about to be published: that needs the price
        of this very moment (fetch_price / fetch_listing).
        """
        self._reading_failure = None
        reading = await self._recent_reading(product_id, canonical_url)
        if reading is None:
            return await self.fetch_price(product_id, canonical_url)
        if reading.price is None:
            self._reading_failure = NO_API_PRICE
            return None
        return PriceQuote(reading.price, reading.previous_price, "EUR", reading.image_url)

    async def _recent_reading(self, product_id: str, canonical_url: str) -> AmazonApiReading | None:
        if self._readings is None:
            return None
        country = country_from_url(canonical_url) or DEFAULT_COUNTRY
        try:
            reading = await self._readings.get_amazon_api_reading(product_id, country)
        except Exception as error:
            logger.info("Amazon API reading of %s not available: %s", product_id, type(error).__name__)
            return None
        if reading is None or self._clock() - reading.checked_at > TRACKED_READING_MAX_AGE:
            return None
        return reading

    async def fetch_listing(self, product_id: str, canonical_url: str) -> PriceQuote | None:
        """Like fetch_price, also with the product's title (for products added by URL alone).

        Someone is waiting for this answer (a link sent to the alerts bot, a link pasted in the admin), so
        Amazon's API is asked first: it answers at once and is never blocked. The page is the fallback.
        Routine price checks (fetch_price) do not use the API: they would spend its daily quota.
        """
        quote = await self._api_listing(product_id, canonical_url)
        if quote is not None:
            return quote
        return await self.fetch_price(product_id, canonical_url, with_title=True)

    async def _api_listing(self, product_id: str, canonical_url: str) -> PriceQuote | None:
        country = country_from_url(canonical_url) or DEFAULT_COUNTRY
        if self._api is None or country != API_COUNTRY:
            return None
        try:
            items = await asyncio.wait_for(self._api.get_items([product_id]), self._api_timeout)
        except Exception as error:
            logger.info("Amazon API listing for %s failed: %s", product_id, type(error).__name__)
            return None
        item = items.get(product_id)
        if self._on_reading is not None:
            try:
                await self._on_reading(product_id, country, item)
            except Exception as error:
                logger.info("Amazon API reading of %s not stored: %s", product_id, type(error).__name__)
        if item is None or item.price is None:
            return None
        return PriceQuote(item.price, item.previous_price, "EUR", item.image_url, item.title)

    async def fetch_price(
        self, product_id: str, canonical_url: str, with_title: bool = False
    ) -> PriceQuote | None:
        # The title is left out by default: the pipeline compares a quote's title with the message's.
        self._reading_failure = None
        if self._prices is None:
            self._no_http_failure = "no HTTP client"
            return None
        country = country_from_url(canonical_url) or DEFAULT_COUNTRY
        try:
            page = await self._prices.fetch(product_id, country)
            if page is None:
                if self._prices.last_failure is None:
                    return self._prices.fail(product_id, f"unsupported country {country}")
                return None
            quote = extract_price(page)
            if quote is None:
                return self._prices.fail(
                    product_id, f"no price in buy box (title: {_page_title(page)!r})"
                )
            image = extract_image_url(page)
            if image is not None:
                quote = replace(quote, image_url=resize_image_url(image))
            if with_title and (title := extract_title(page)) is not None:
                quote = replace(quote, title=title)
            self._prices.succeed(product_id)
            return quote
        except Exception as error:
            logger.warning("Amazon price for %s failed: %s: %s", product_id, type(error).__name__, error)
            return self._prices.fail(product_id, f"network error ({type(error).__name__})")
