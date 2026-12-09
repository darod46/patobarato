"""Ends the AliExpress deals whose price went up.

AliExpress's affiliate API says nothing about when a price ends, but it gives today's price of any
product. Every few hours this runner asks it for the active deals and ends the ones that now cost more
than when they were published; the ``ended_posts`` runner then edits their Telegram posts.

Only deals whose published price came from the API are checked: a price copied from a channel's message
may include a coupon or coins, and comparing it with the API's price would end good deals.
"""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from decimal import Decimal

from patobarato.core.pipeline import utcnow
from patobarato.models import ApiSource
from patobarato.storage.repository import Repository
from patobarato.stores.registry import StoreRegistry

logger = logging.getLogger("patobarato.aliexpress_deal_check")

STORE = "aliexpress"
COUNTRY = "ES"
DEFAULT_BATCH = 200
DEFAULT_MAX_AGE_DAYS = 30
DEFAULT_RECHECK_HOURS = 12
# AliExpress prices move a few cents with the exchange rate: a rise within this margin is the same price.
DEFAULT_TOLERANCE_PCT = 2
DEFAULT_DELAY_SECONDS = 0.5
# Since this day the bot asks the API for the price a buyer in Spain sees. Deals published before were
# priced without that and are not comparable: they are left alone. sources.config.since moves the date.
DEFAULT_SINCE = datetime(2026, 12, 10, tzinfo=UTC)


def _since(config: dict) -> datetime:
    raw = config.get("since")
    if isinstance(raw, str):
        try:
            parsed = datetime.fromisoformat(raw)
            return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)
        except ValueError:
            logger.warning("AliExpressDealCheck: config.since no es una fecha válida; se usa la de por defecto")
    return DEFAULT_SINCE


class AliExpressDealChecker:
    type = "aliexpress_deal_check"

    def __init__(
        self,
        registry: StoreRegistry,
        repo: Repository,
        clock: Callable[[], datetime] = utcnow,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        delay_seconds: float = DEFAULT_DELAY_SECONDS,
    ) -> None:
        self._registry = registry
        self._repo = repo
        self._clock = clock
        self._sleep = sleep
        self._delay = delay_seconds

    async def run(self, source: ApiSource) -> None:
        store = self._registry.get(STORE)
        if store is None:
            return
        config = source.config
        tolerance = Decimal(str(config.get("tolerance_pct", DEFAULT_TOLERANCE_PCT))) / 100
        deals = await self._repo.list_api_priced_deals_to_check(
            STORE,
            self._clock(),
            int(config.get("max_age_days", DEFAULT_MAX_AGE_DAYS)),
            int(config.get("recheck_hours", DEFAULT_RECHECK_HOURS)),
            int(config.get("batch", DEFAULT_BATCH)),
            published_after=_since(config),
        )
        ended = kept = unknown = failed = 0
        for index, deal in enumerate(deals):
            if index:
                await self._sleep(self._delay)
            try:
                quote = await store.fetch_price(deal.asin, store.canonical_url(deal.asin, COUNTRY))
            except Exception as e:
                # Not marked as checked: the next pass tries again.
                failed += 1
                logger.info("AliExpressDealCheck: %s sin respuesta (%s)", deal.asin, type(e).__name__)
                continue
            now = self._clock()
            if quote is None or quote.price is None or quote.price <= 0:
                # No price to compare (product gone from the API, or its request failed inside the store).
                unknown += 1
                await self._repo.mark_checked(deal.publication_id, now)
            elif quote.price > deal.published_price * (1 + tolerance):
                ended += 1
                await self._repo.end_publication(deal.publication_id, now)
                logger.info(
                    "AliExpressDealCheck: %s publicado %s ahora %s -> terminado",
                    deal.asin,
                    deal.published_price,
                    quote.price,
                )
            else:
                kept += 1
                await self._repo.mark_checked(deal.publication_id, now)
        if deals:
            logger.info(
                "AliExpressDealCheck: %d revisados, %d terminados, %d siguen, %d sin precio, %d fallidos",
                len(deals),
                ended,
                kept,
                unknown,
                failed,
            )
