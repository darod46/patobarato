"""Runner ``guide_aliexpress``: finds each guide item on AliExpress and adds it as a second store.

Matching is deliberately strict, because a wrong match would show the price of a different product
(AliExpress has many look-alikes and fakes). A candidate is accepted only when:

* the seller's store name contains the brand (the official store, «Anker Official Store»), and
* the title contains the brand and every model token of the item name (tokens with digits, e.g.
  «WH-CH520», «Q30», «20.000»; with none, the word after the brand, e.g. «Pixi»).

Items with no accepted candidate stay Amazon-only and are searched again after ``recheck_days``.
"""

import asyncio
import logging
import re
import unicodedata
from collections.abc import Awaitable, Callable
from datetime import datetime, timedelta

from patobarato.core.pipeline import utcnow
from patobarato.models import ApiSource, GuideItemToMatch
from patobarato.storage.repository import Repository
from patobarato.stores.aliexpress_client import AliExpressClient, AliProduct

logger = logging.getLogger("patobarato.guide_aliexpress")

STORE = "aliexpress"
DEFAULT_BATCH = 20
DEFAULT_RECHECK_DAYS = 14
DEFAULT_DELAY_SECONDS = 2.0
PAGE_SIZE = 20
NOTE = "Tienda oficial"


def _compact(text: str) -> str:
    """Lower case, no accents, only letters and digits: «Oral-B iO 2» → «oralbio2»."""
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", text)


def _tokens(name: str) -> list[str]:
    # «20.000 mAh» is one number; «(2 cables)» and similar notes are not part of the model.
    name = re.sub(r"\([^)]*\)", " ", name)
    name = re.sub(r"(?<=\d)[.,](?=\d{3}\b)", "", name)
    return [t for t in re.split(r"[\s/]+", name) if t]


def key_tokens(name: str) -> tuple[str, list[str]] | None:
    """(brand, model tokens) of a guide item name, compacted; None when it cannot be matched safely."""
    words = _tokens(name)
    if len(words) < 2:
        return None
    brand = _compact(words[0])
    if len(brand) < 2:
        return None
    models = [c for c in (_compact(w) for w in words[1:]) if len(c) >= 2 and any(ch.isdigit() for ch in c)]
    if not models:
        second = _compact(words[1])
        if len(second) < 3:
            return None
        models = [second]
    return brand, models


def accepts(name: str, product: AliProduct) -> bool:
    """Whether ``product`` is the same product as the guide item ``name`` (see the module rules)."""
    keys = key_tokens(name)
    if keys is None:
        return False
    brand, models = keys
    if brand not in _compact(product.shop_name):
        return False
    title = _compact(product.title)
    return brand in title and all(m in title for m in models)


def best_match(name: str, candidates: list[AliProduct]) -> AliProduct | None:
    """The first accepted candidate (the API returns them by sales volume)."""
    return next((p for p in candidates if accepts(name, p)), None)


class GuideAliExpressMatcher:
    type = "guide_aliexpress"

    def __init__(
        self,
        client: AliExpressClient,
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
        recheck = timedelta(days=float(cfg.get("recheck_days", DEFAULT_RECHECK_DAYS)))
        delay = float(cfg.get("delay_seconds", DEFAULT_DELAY_SECONDS))
        now = self._clock()
        items = await self._repo.list_guide_items_to_match(STORE, now - recheck, batch)
        matched = 0
        for index, item in enumerate(items):
            if index:
                await self._sleep(delay)
            try:
                matched += await self._match(item, now)
            except Exception as e:  # noqa: BLE001 - one item never stops the batch
                logger.error("GuideAliExpress: item %d failed: %s: %s", item.item_id, type(e).__name__, e)
        if items:
            logger.info("GuideAliExpress: %d items searched, %d matched", len(items), matched)

    async def _match(self, item: GuideItemToMatch, now: datetime) -> int:
        if key_tokens(item.name) is None:
            await self._repo.mark_guide_item_match_checked(item.item_id, STORE, now)
            return 0
        candidates = await self._client.product_query(item.name, [], PAGE_SIZE, 1)
        found = best_match(item.name, candidates)
        if found is not None:
            await self._repo.add_guide_item_store(
                item.item_id, STORE, found.product_id, self._canonical_url(found.product_id), NOTE
            )
            logger.info("GuideAliExpress: item %d matched to %s", item.item_id, found.product_id)
        await self._repo.mark_guide_item_match_checked(item.item_id, STORE, now)
        return 1 if found is not None else 0
