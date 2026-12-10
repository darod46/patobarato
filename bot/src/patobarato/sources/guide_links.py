"""Runner ``guide_links``: keeps the AliExpress links of the guides alive.

AliExpress listings disappear all the time (the seller removes them or opens a new one for the same
product), and a guide then links to a «page not found». Every few hours this runner asks the affiliate
API for each listing a guide links to:

* still served: nothing to do;
* not served twice in a row, and the bot had read its price before (so it used to be served): the
  product is searched again by the name it has in the guide and the link is pointed at another listing
  of the same product; with no safe replacement, the link is taken off the guide on the web.

A listing the API never priced is left alone: not every AliExpress listing is in the affiliate
programme, so «not served» says nothing about whether its page still exists.

A replacement must be the same product, not a look-alike or an accessory: brand and model in the title
(``guide_aliexpress`` rules) and a price close to the last one read. Without a known price, only the
brand's official store is trusted.
"""

import asyncio
import logging
import re
from collections.abc import Awaitable, Callable
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Protocol

from patobarato.core.pipeline import utcnow
from patobarato.models import ApiSource, GuideStoreLink
from patobarato.sources.guide_aliexpress import _compact, accepts, key_tokens
from patobarato.storage.repository import Repository
from patobarato.stores.aliexpress_client import AliProduct

logger = logging.getLogger("patobarato.guide_links")

STORE = "aliexpress"
DEFAULT_BATCH = 30
DEFAULT_RECHECK_HOURS = 12
DEFAULT_DELAY_SECONDS = 1.0
PAGE_SIZE = 20
# Consecutive «not served» answers before a listing is taken for gone (one may be an API hiccup).
MISSES_FOR_GONE = 2
# A replacement costs between these factors of the last price read: a case or a bundle does not.
PRICE_FLOOR = Decimal("0.6")
PRICE_CEILING = Decimal("1.6")
_NOTES = re.compile(r"\([^)]*\)")


class LinkApi(Protocol):
    async def product_detail(self, product_id: str) -> AliProduct | None: ...

    async def product_query(
        self, keywords: str, category_ids: list[str], page_size: int, page_no: int
    ) -> list[AliProduct]: ...


# Words that make a different model of the same family («X8» / «X8 Pro» / «X8 Pro Max»).
VARIANT_WORDS = frozenset(
    {"pro", "max", "plus", "ultra", "lite", "se", "fe", "neo", "turbo", "slim", "xl", "s", "t", "i"}
)


def _words(text: str) -> list[str]:
    return [w for w in (_compact(part) for part in re.split(r"[^\w+]+", text)) if w]


def _same_product_title(name: str, product: AliProduct) -> bool:
    """Every word of the guide's name is in the listing's title, and the listing is not another model
    of the family: «POCO X8 Pro» is neither «POCO X8» nor «POCO X8 Pro Max»."""
    if key_tokens(name) is None:
        return False
    wanted = _words(_NOTES.sub(" ", name))
    title_words = set(_words(product.title))
    title = _compact(product.title)
    if not all(w in title_words or (len(w) > 2 and w in title) for w in wanted):
        return False
    return (title_words & VARIANT_WORDS) == (set(wanted) & VARIANT_WORDS)


def _price_fits(product: AliProduct, last_price: Decimal) -> bool:
    return last_price * PRICE_FLOOR <= product.price <= last_price * PRICE_CEILING


def replacement(
    name: str, candidates: list[AliProduct], last_price: Decimal | None, dead_id: str
) -> AliProduct | None:
    """Another listing of the same product, or None when none is safe (see the module rules).

    ``candidates`` come by sales volume: the first that fits wins, the official store first.
    """
    usable = [c for c in candidates if c.product_id != dead_id]
    if last_price is not None:
        usable = [c for c in usable if _price_fits(c, last_price)]
    official = next((c for c in usable if accepts(name, c) and _same_product_title(name, c)), None)
    if official is not None or last_price is None:
        return official
    return next((c for c in usable if _same_product_title(name, c)), None)


class GuideLinkChecker:
    type = "guide_links"

    def __init__(
        self,
        client: LinkApi,
        repo: Repository,
        canonical_url: Callable[[str], str],
        clock: Callable[[], datetime] = utcnow,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ) -> None:
        self._client = client
        self._repo = repo
        self._canonical_url = canonical_url
        self._clock = clock
        self._sleep = sleep

    async def run(self, source: ApiSource) -> None:
        cfg = source.config
        batch = int(cfg.get("batch", DEFAULT_BATCH))
        recheck = timedelta(hours=float(cfg.get("recheck_hours", DEFAULT_RECHECK_HOURS)))
        delay = float(cfg.get("delay_seconds", DEFAULT_DELAY_SECONDS))
        now = self._clock()
        links = await self._repo.list_guide_store_links(STORE, now - recheck, batch)
        counts = {"alive": 0, "replaced": 0, "removed": 0, "waiting": 0, "failed": 0}
        for index, link in enumerate(links):
            if index:
                await self._sleep(delay)
            try:
                counts[await self._check(link, now)] += 1
            except Exception as e:  # noqa: BLE001 - one link never stops the batch
                counts["failed"] += 1
                logger.info("GuideLinks: enlace %d sin comprobar (%s)", link.id, type(e).__name__)
        if links:
            logger.info(
                "GuideLinks: %d enlaces revisados, %d siguen, %d sustituidos, %d retirados, %d en espera, "
                "%d fallidos",
                len(links),
                counts["alive"],
                counts["replaced"],
                counts["removed"],
                counts["waiting"],
                counts["failed"],
            )

    async def _check(self, link: GuideStoreLink, now: datetime) -> str:
        if await self._client.product_detail(link.external_id) is not None:
            await self._repo.record_guide_link_check(link.id, now, 0, False)
            return "alive"
        misses = link.misses + 1
        if link.last_price is None or misses < MISSES_FOR_GONE:
            # Never priced (not in the affiliate API, so nothing can be said), or a first miss.
            await self._repo.record_guide_link_check(link.id, now, misses, False)
            return "waiting"
        candidates = await self._client.product_query(link.name, [], PAGE_SIZE, 1)
        found = replacement(link.name, candidates, link.last_price, link.external_id)
        if found is None:
            await self._repo.record_guide_link_check(link.id, now, misses, True)
            logger.info("GuideLinks: %s ya no existe y no hay sustituto: retirado de la guía", link.external_id)
            return "removed"
        await self._repo.relink_guide_store(
            link.id, found.product_id, self._canonical_url(found.product_id), now
        )
        logger.info("GuideLinks: %s ya no existe: sustituido por %s", link.external_id, found.product_id)
        return "replaced"
