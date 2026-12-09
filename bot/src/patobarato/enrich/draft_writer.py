"""Writes the texts of a draft made from a pasted link, with DeepSeek, right when the draft is created.

The post title replaces the store's (long, noisy) title; the short title, description and category
are the ones the web shows. A failure never loses the draft: the job reports it and the admin can ask
again from the draft.
"""

import logging
from collections.abc import Callable
from datetime import datetime

from patobarato.core.pipeline import utcnow
from patobarato.enrich.deepseek import DeepSeekClient, DeepSeekError
from patobarato.enrich.product_text import (
    SYSTEM,
    build_draft_prompt,
    parse_draft_answer,
    why_rejected,
)
from patobarato.storage.repository import Repository, is_placeholder_title

logger = logging.getLogger("patobarato.draft_writer")

# Answers that break the text rules are asked again this many times in total.
ATTEMPTS = 2


class DraftTextError(Exception):
    """DeepSeek gave no usable answer (after its own retries and ours)."""


class MissingTitleError(DraftTextError):
    """The product has no real name yet (the store page could not be read): nothing to write from."""


class DraftWriter:
    def __init__(
        self,
        client: DeepSeekClient,
        repo: Repository,
        clock: Callable[[], datetime] = utcnow,
    ) -> None:
        self._client = client
        self._repo = repo
        self._clock = clock

    async def write(self, publication_id: int, *, force: bool = False) -> dict:
        """Writes the texts and returns a note for the job result.

        Without ``force`` a product whose text was edited by hand keeps it (``{"text": "manual"}``).
        Raises ``DraftTextError`` when DeepSeek fails, ``LookupError`` when the publication is gone.
        """
        product = await self._repo.publication_product(publication_id)
        if product is None:
            raise LookupError(publication_id)
        if product.description_manual and not force:
            return {"text": "manual"}
        if not product.title.strip() or is_placeholder_title(product.title):
            # Without a name DeepSeek can only make something up (or answer that it cannot).
            raise MissingTitleError(publication_id)
        prompt = build_draft_prompt(product.title)
        for _ in range(ATTEMPTS):
            try:
                answer = await self._client.json_completion(SYSTEM, prompt, max_tokens=600)
            except DeepSeekError as e:
                logger.info("DraftWriter: publicación %d sin respuesta (%s)", publication_id, e)
                raise DraftTextError(str(e)) from e
            draft = parse_draft_answer(answer)
            if draft is None:
                logger.info("DraftWriter: publicación %d, respuesta descartada: %s", publication_id, why_rejected(answer))
                continue
            if draft.title:
                await self._repo.update_product_title(product.product_id, draft.title)
            if draft.tagline:
                await self._repo.set_product_tagline(product.product_id, draft.tagline)
            await self._repo.save_product_text(
                product.product_id,
                draft.text.description,
                draft.text.category,
                self._clock(),
                short_title=draft.text.short_title,
                force=force,
            )
            return {"text": "deepseek"}
        raise DraftTextError("respuesta no válida")
