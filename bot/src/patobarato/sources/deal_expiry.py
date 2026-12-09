"""Ends the Amazon deals whose promotion is over.

Amazon's API tells when a named promotion (lightning deal, limited-time deal) ends; the bot stores it with
each reading. Every few minutes this runner ends the active deals whose end time has passed, so the web
stops showing them as live and the ``ended_posts`` runner edits their Telegram posts. A plain price cut has
no end time: those are still ended by ``check-deals`` when the price goes up.
"""

import logging
from collections.abc import Callable
from datetime import datetime

from patobarato.core.pipeline import utcnow
from patobarato.models import ApiSource
from patobarato.storage.repository import Repository

logger = logging.getLogger("patobarato.deal_expiry")


class DealExpirySource:
    type = "deal_expiry"

    def __init__(self, repo: Repository, clock: Callable[[], datetime] = utcnow) -> None:
        self._repo = repo
        self._clock = clock

    async def run(self, source: ApiSource) -> None:
        try:
            now = self._clock()
            ids = await self._repo.list_expired_deal_publications(now)
            for publication_id in ids:
                await self._repo.end_publication(publication_id, now)
            if ids:
                logger.info("DealExpiry: %d chollos terminados al acabar su oferta", len(ids))
        except Exception as e:
            logger.warning("DealExpiry: failed: %s", type(e).__name__)
