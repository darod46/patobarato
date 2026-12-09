"""Reads from Amazon's API the price and photo of every Amazon product the web shows.

Amazon Associates only lets a site show prices and images that come from its API
and were read in the last 24 hours, so this runner goes over the active deals,
the products with a price alert and the guide products several times a day and
stores each reading in ``amazon_api_items``. The web shows nothing else of Amazon.
"""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Protocol

from patobarato.core.pipeline import utcnow
from patobarato.models import AmazonApiReading, ApiSource
from patobarato.storage.repository import Repository
from patobarato.stores.amazon_creators import MAX_ITEMS, CreatorsItem, CreatorsThrottled

logger = logging.getLogger("patobarato.amazon_api")

# A new account may make one request per second (8640 a day); each request reads ten products.
DEFAULT_DELAY_SECONDS = 1.1
# Longest wait honoured when the API throttles a request and says when to come back.
MAX_THROTTLE_WAIT_SECONDS = 120.0
DEFAULT_THROTTLE_WAIT_SECONDS = 10.0


class ItemsApi(Protocol):
    async def get_items(self, asins: list[str]) -> dict[str, CreatorsItem]: ...


def _reading(asin: str, country: str, item: CreatorsItem | None, now: datetime) -> AmazonApiReading:
    # A product the API does not serve is stored empty: its last reading must not stay on the web.
    return AmazonApiReading(
        asin=asin,
        country=country,
        price=item.price if item else None,
        previous_price=item.previous_price if item else None,
        image_url=item.image_url if item else None,
        availability=item.availability if item else None,
        checked_at=now,
        deal_ends_at=item.deal_ends_at if item else None,
        deal_access=item.deal_access if item else None,
    )


def reading_sink(repo: Repository, clock: Callable[[], datetime] = utcnow):
    """Callback for AmazonStore: stores what the API said when a listing was asked for."""

    async def store(asin: str, country: str, item: CreatorsItem | None) -> None:
        await repo.save_amazon_api_readings([_reading(asin, country, item, clock())])

    return store


# A deal about to be posted waits this long for the API at most, and this long after being throttled.
READ_TIMEOUT_SECONDS = 6.0
READ_THROTTLE_WAIT_SECONDS = 1.2


class AmazonApiReader:
    """Reads one product right when its deal is published.

    The refresher only passes every few hours; without this a new Amazon deal would sit on the web
    without price or photo until the next pass. Never raises and never waits long: if the reading
    fails, the deal goes out anyway and the refresher reads it later.
    """

    def __init__(
        self,
        api: ItemsApi,
        repo: Repository,
        clock: Callable[[], datetime] = utcnow,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        timeout_seconds: float = READ_TIMEOUT_SECONDS,
    ) -> None:
        self._api = api
        self._repo = repo
        self._clock = clock
        self._sleep = sleep
        self._timeout = timeout_seconds

    async def _get(self, asin: str) -> dict[str, CreatorsItem]:
        try:
            return await self._api.get_items([asin])
        except CreatorsThrottled:
            # The refresher may be in the middle of a pass (one request per second).
            await self._sleep(READ_THROTTLE_WAIT_SECONDS)
            return await self._api.get_items([asin])

    async def read(self, asin: str, country: str) -> AmazonApiReading | None:
        """The reading just taken and stored, or None when the API did not answer in time."""
        try:
            items = await asyncio.wait_for(self._get(asin), self._timeout)
            reading = _reading(asin, country, items.get(asin), self._clock())
            await self._repo.save_amazon_api_readings([reading])
            return reading
        except Exception as e:  # never between a deal and its post
            logger.info("AmazonApi: lectura al publicar fallida (%s)", type(e).__name__)
            return None


class AmazonApiRefresher:
    type = "amazon_api"

    def __init__(
        self,
        api: ItemsApi,
        repo: Repository,
        clock: Callable[[], datetime] = utcnow,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        delay_seconds: float = DEFAULT_DELAY_SECONDS,
    ) -> None:
        self._api = api
        self._repo = repo
        self._clock = clock
        self._sleep = sleep
        self._delay = delay_seconds

    async def run(self, source: ApiSource) -> None:
        """Raises on an API failure (the scheduler records it); what was read before stays stored."""
        asins = await self._repo.list_amazon_api_asins(source.country)
        priced = missing = timed = 0
        try:
            for start in range(0, len(asins), MAX_ITEMS):
                if start:
                    await self._sleep(self._delay)
                batch = asins[start : start + MAX_ITEMS]
                items = await self._get(batch)
                now = self._clock()
                readings = []
                for asin in batch:
                    item = items.get(asin)
                    if item is None:
                        missing += 1
                    elif item.price is not None:
                        priced += 1
                        timed += item.deal_ends_at is not None
                    readings.append(_reading(asin, source.country, item, now))
                await self._repo.save_amazon_api_readings(readings)
        finally:
            if asins:
                logger.info(
                    "AmazonApi: %d products, %d with price, %d not served, %d with a deal end time",
                    len(asins),
                    priced,
                    missing,
                    timed,
                )

    async def _get(self, batch: list[str]) -> dict[str, CreatorsItem]:
        try:
            return await self._api.get_items(batch)
        except CreatorsThrottled as throttled:
            wait = min(throttled.retry_after or DEFAULT_THROTTLE_WAIT_SECONDS, MAX_THROTTLE_WAIT_SECONDS)
            logger.warning("AmazonApi: throttled, waiting %.0f s", wait)
            await self._sleep(wait)
            return await self._api.get_items(batch)
