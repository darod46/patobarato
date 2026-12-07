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
        priced = missing = 0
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
                    # A product the API does not serve is stored empty: its last reading must not stay on the web.
                    readings.append(
                        AmazonApiReading(
                            asin=asin,
                            country=source.country,
                            price=item.price if item else None,
                            previous_price=item.previous_price if item else None,
                            image_url=item.image_url if item else None,
                            availability=item.availability if item else None,
                            checked_at=now,
                        )
                    )
                await self._repo.save_amazon_api_readings(readings)
        finally:
            if asins:
                logger.info(
                    "AmazonApi: %d products, %d with price, %d not served", len(asins), priced, missing
                )

    async def _get(self, batch: list[str]) -> dict[str, CreatorsItem]:
        try:
            return await self._api.get_items(batch)
        except CreatorsThrottled as throttled:
            wait = min(throttled.retry_after or DEFAULT_THROTTLE_WAIT_SECONDS, MAX_THROTTLE_WAIT_SECONDS)
            logger.warning("AmazonApi: throttled, waiting %.0f s", wait)
            await self._sleep(wait)
            return await self._api.get_items(batch)
