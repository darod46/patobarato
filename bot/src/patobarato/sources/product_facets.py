"""Extracts brand, type and model of each product, and the «is it for you?» notes of its deal page.

Runs after ``product_enrich``: it takes the newest products that already have a description and no
facets yet, and gives each one up to three passes before leaving it alone.

Only products with a deal published since the feature went live are done (``config.since`` overrides the
date): the old catalogue is left as it is, and an old product gets its facets when a new deal brings it back.
"""

import logging
from collections.abc import Callable
from datetime import UTC, datetime

from patobarato.core.pipeline import utcnow
from patobarato.enrich.deepseek import DeepSeekClient, DeepSeekError, DeepSeekFatal
from patobarato.enrich.product_facets import build_facets_prompt, parse_facets, parse_tagline
from patobarato.enrich.product_text import SYSTEM
from patobarato.models import ApiSource
from patobarato.storage.repository import Repository

logger = logging.getLogger("patobarato.product_facets")

DEFAULT_BATCH = 40
# The day the feature went live. sources.config.since (an ISO date or timestamp) moves it.
DEFAULT_SINCE = datetime(2026, 12, 7, tzinfo=UTC)


def _since(config: dict) -> datetime:
    raw = config.get("since")
    if isinstance(raw, str):
        try:
            parsed = datetime.fromisoformat(raw)
            return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)
        except ValueError:
            logger.warning("ProductFacets: config.since no es una fecha válida; se usa la de por defecto")
    return DEFAULT_SINCE


class ProductFacetsRunner:
    type = "product_facets"

    def __init__(
        self,
        client: DeepSeekClient,
        repo: Repository,
        clock: Callable[[], datetime] = utcnow,
    ) -> None:
        self._client = client
        self._repo = repo
        self._clock = clock

    async def run(self, source: ApiSource) -> None:
        batch = int(source.config.get("batch", DEFAULT_BATCH))
        products = await self._repo.products_for_facets(batch, _since(source.config))
        done = failed = 0
        for product in products:
            try:
                answer = await self._client.json_completion(
                    SYSTEM, build_facets_prompt(product.title, product.description), max_tokens=500
                )
            except DeepSeekFatal as e:
                # Bad key or no balance: every other call would fail the same way.
                logger.warning("ProductFacets: DeepSeek no disponible (%s); se reintenta en la próxima pasada", e)
                break
            except DeepSeekError as e:
                logger.info("ProductFacets: producto %d sin respuesta (%s)", product.id, e)
                answer = None
            facets = parse_facets(answer, product.title) if answer is not None else None
            if facets is None:
                failed += 1
                await self._repo.record_facets_failure(product.id, product.attempts + 1)
                continue
            await self._repo.save_product_facets(product.id, facets, self._clock())
            tagline = parse_tagline(answer) if answer is not None else None
            if tagline is not None and not await self._repo.product_tagline(product.id):
                await self._repo.set_product_tagline(product.id, tagline)
            done += 1
        if products:
            logger.info("ProductFacets: %d productos, %d fallidos", done, failed)
