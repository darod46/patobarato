"""Tells IndexNow search engines (Bing, Yandex, Seznam, Naver, Yep) about new pages of the web.

Google does not use IndexNow. The key is public by design: the web serves it at ``/<key>.txt``
(web/public), which proves the site is ours.
"""

import logging
from typing import Protocol
from urllib.parse import urlsplit

import httpx

logger = logging.getLogger("patobarato.indexnow")

ENDPOINT = "https://api.indexnow.org/indexnow"


class IndexNowSender(Protocol):
    async def notify(self, urls: list[str]) -> None: ...


class IndexNowNotifier:
    def __init__(self, http: httpx.AsyncClient, key: str | None, site_url: str) -> None:
        self._http = http
        self._key = key or None
        self._site = site_url.rstrip("/")
        self._host = urlsplit(self._site).netloc

    async def notify(self, urls: list[str]) -> None:
        """Sends the site's URLs (others are dropped). Failures are logged, never raised."""
        if self._key is None:
            return
        own = list(dict.fromkeys(u for u in urls if u.startswith(self._site + "/")))
        if not own:
            return
        body = {
            "host": self._host,
            "key": self._key,
            "keyLocation": f"{self._site}/{self._key}.txt",
            "urlList": own,
        }
        try:
            response = await self._http.post(ENDPOINT, json=body)
        except httpx.HTTPError as e:
            logger.warning("IndexNow: %d URL(s) not sent (%s)", len(own), type(e).__name__)
            return
        if not response.is_success:
            logger.warning("IndexNow: %d URL(s) rejected (HTTP %d)", len(own), response.status_code)
            return
        logger.info("IndexNow: %d URL(s) sent", len(own))
