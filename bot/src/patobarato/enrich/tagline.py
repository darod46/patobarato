"""The one-line hook under the title of a Telegram post («para qué sirve»), written by DeepSeek.

A post needs the line right when it goes out, usually before the ``product_enrich`` runner has seen the
product. So this is also where a new product gets everything DeepSeek writes about it, in ONE call:
description, short name and category, the facets and the line. A product that already has part of it is
only asked for what it lacks, and one that has its line costs no call at all.

It must never hold a post back: any failure, or an answer that takes too long, means a post without the
line (and the runners pick the product up later).
"""

import asyncio
import logging
from collections.abc import Callable
from datetime import datetime
from typing import Protocol

from patobarato.enrich.product_facets import (
    build_facets_prompt,
    build_full_prompt,
    build_tagline_prompt,
    parse_facets,
    parse_full,
    parse_tagline,
)
from patobarato.enrich.product_text import SYSTEM
from patobarato.storage.repository import Repository, is_placeholder_title

logger = logging.getLogger("patobarato.tagline")

DEFAULT_TIMEOUT_SECONDS = 12.0
FULL_MAX_TOKENS = 900
FACETS_MAX_TOKENS = 500
TAGLINE_MAX_TOKENS = 120


class _Completions(Protocol):
    async def json_completion(self, system: str, user: str, *, max_tokens: int = 400) -> dict: ...


def _utcnow() -> datetime:
    from patobarato.core.pipeline import utcnow

    return utcnow()


class TaglineWriter:
    def __init__(
        self,
        client: _Completions,
        repo: Repository,
        clock: Callable[[], datetime] = _utcnow,
        timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
    ) -> None:
        self._client = client
        self._repo = repo
        self._clock = clock
        self._timeout = timeout_seconds

    async def _ask(self, prompt: str, max_tokens: int) -> dict:
        return await asyncio.wait_for(
            self._client.json_completion(SYSTEM, prompt, max_tokens=max_tokens), self._timeout
        )

    async def tagline_for(self, product_id: int, title: str) -> str | None:
        try:
            state = await self._repo.product_enrich_state(product_id)
            if state.tagline:
                return state.tagline
            if not title.strip() or is_placeholder_title(title):
                return None
            if state.description is None:
                # New product: one call writes all of it, so the runners find nothing left to do.
                full = parse_full(await self._ask(build_full_prompt(title), FULL_MAX_TOKENS), title)
                if full.text is not None:
                    await self._repo.save_product_text(
                        product_id,
                        full.text.description,
                        full.text.category,
                        self._clock(),
                        short_title=full.text.short_title,
                    )
                facets, tagline = full.facets, full.tagline
            elif not state.has_facets:
                answer = await self._ask(build_facets_prompt(title, state.description), FACETS_MAX_TOKENS)
                facets, tagline = parse_facets(answer, title), parse_tagline(answer)
            else:
                facets = None
                tagline = parse_tagline(await self._ask(build_tagline_prompt(title), TAGLINE_MAX_TOKENS))
            if facets is not None:
                await self._repo.save_product_facets(product_id, facets, self._clock())
            if tagline is not None:
                await self._repo.set_product_tagline(product_id, tagline)
            return tagline
        except Exception as e:  # never between a deal and its post
            logger.info("Tagline: producto %d sin frase (%s)", product_id, type(e).__name__)
            return None
