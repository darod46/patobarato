"""The one-line hook under the title of a Telegram post («para qué sirve»), written by DeepSeek.

Written once per product and stored, so a republished or edited post carries the same line. It must
never hold a post back: any failure, or an answer that takes too long, means a post without the line.
"""

import asyncio
import logging
from typing import Protocol

from patobarato.enrich.product_facets import build_tagline_prompt, parse_tagline
from patobarato.enrich.product_text import SYSTEM
from patobarato.storage.repository import Repository, is_placeholder_title

logger = logging.getLogger("patobarato.tagline")

DEFAULT_TIMEOUT_SECONDS = 8.0


class _Completions(Protocol):
    async def json_completion(self, system: str, user: str, *, max_tokens: int = 400) -> dict: ...


class TaglineWriter:
    def __init__(
        self, client: _Completions, repo: Repository, timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS
    ) -> None:
        self._client = client
        self._repo = repo
        self._timeout = timeout_seconds

    async def tagline_for(self, product_id: int, title: str) -> str | None:
        try:
            stored = await self._repo.product_tagline(product_id)
            if stored:
                return stored
            if not title.strip() or is_placeholder_title(title):
                return None
            answer = await asyncio.wait_for(
                self._client.json_completion(SYSTEM, build_tagline_prompt(title), max_tokens=120),
                self._timeout,
            )
            tagline = parse_tagline(answer)
            if tagline is not None:
                await self._repo.set_product_tagline(product_id, tagline)
            return tagline
        except Exception as e:  # never between a deal and its post
            logger.info("Tagline: producto %d sin frase (%s)", product_id, type(e).__name__)
            return None
