"""Extracts brand, type and model of each product, and the «is it for you?» notes of its deal page.

Runs after ``product_enrich``: it takes the newest products that already have a description and no
facets yet, and gives each one up to three passes before leaving it alone.
"""

import logging
from collections.abc import Callable
from datetime import datetime

from patobarato.core.pipeline import utcnow
from patobarato.enrich.deepseek import DeepSeekClient, DeepSeekError, DeepSeekFatal
from patobarato.enrich.product_facets import build_facets_prompt, parse_facets
from patobarato.enrich.product_text import SYSTEM
from patobarato.models import ApiSource
from patobarato.storage.repository import Repository

logger = logging.getLogger("patobarato.product_facets")

DEFAULT_BATCH = 40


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
        products = await self._repo.products_for_facets(batch)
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
            done += 1
        if products:
            logger.info("ProductFacets: %d productos, %d fallidos", done, failed)
