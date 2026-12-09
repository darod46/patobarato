"""Admin-driven publishing: publish a draft post and sync an edited one."""

import logging
from collections.abc import Callable
from datetime import datetime
from typing import Protocol

from patobarato.core.pipeline import AmazonReadSource, ImageDownloader, with_deal_end
from patobarato.models import AmazonApiReading, ParsedOffer, PostData, PublicationStatus
from patobarato.publishing.format import format_caption, format_ended_caption
from patobarato.publishing.telegram_publisher import ChannelMismatchError, can_retry_without_photo
from patobarato.publishing.web_links import deal_url
from patobarato.storage.repository import Repository
from patobarato.stores.registry import StoreRegistry

logger = logging.getLogger("patobarato.admin.posts")


class PostError(Exception):
    """A user-facing (Spanish) reason why a post action cannot be done."""


class PostPublisher(Protocol):
    async def publish(self, caption: str, photo: bytes | None) -> tuple[int, int]: ...

    async def edit(self, chat_id: int, message_id: int, caption: str) -> None: ...


def caption_for(
    post: PostData,
    registry: StoreRegistry,
    now: datetime,
    site_url: str | None = None,
    reading: AmazonApiReading | None = None,
) -> str:
    """An ended post keeps the time its price was published; a new or edited one shows ``now``.

    With ``site_url`` (AMAZON_LINKS_TO_WEB on), an Amazon post links to its deal page on the web.
    """
    store = registry.get(post.store)
    store_name = store.name if store is not None else post.store.capitalize()
    offer = ParsedOffer(
        asin="",
        country=post.country,
        store=post.store,
        title=post.title,
        price=post.price,
        previous_price=post.previous_price,
        coupon=post.coupon,
        hashtags=list(post.hashtags),
        canonical_url=post.affiliate_url,
        product_url=post.affiliate_url,
        image_url=post.image_url,
        affiliate_url=post.affiliate_url,
        price_before_coupon=post.price_before_coupon,
        tagline=post.tagline,
    )
    # The end of Amazon's promotion, from what its API last said about the product.
    offer = with_deal_end(offer, reading)
    web_url = (
        deal_url(site_url, post.store, post.asin, post.slug, preview=True)
        if site_url and post.store == "amazon" and post.slug and post.asin
        else None
    )
    link = web_url or post.affiliate_url
    web = web_url is not None
    if post.status == PublicationStatus.ENDED:
        return format_ended_caption(
            offer, link, store_name, priced_at=post.published_at or now, web=web
        )
    return format_caption(offer, link, store_name, priced_at=now, web=web)


class PostService:
    def __init__(
        self,
        repo: Repository,
        publisher: PostPublisher,
        registry: StoreRegistry,
        image_downloader: ImageDownloader,
        clock: Callable[[], datetime],
        site_url: str | None = None,
        amazon_reader: "AmazonReadSource | None" = None,
    ) -> None:
        self._site_url = site_url
        self._amazon_reader = amazon_reader
        self._repo = repo
        self._publisher = publisher
        self._registry = registry
        self._image_downloader = image_downloader
        self._clock = clock

    async def _stored_reading(self, post: PostData) -> AmazonApiReading | None:
        """What Amazon's API last said about the post's product; a failure only loses the «termina» line."""
        if post.store != "amazon" or not post.asin:
            return None
        try:
            return await self._repo.get_amazon_api_reading(post.asin, post.country)
        except Exception as e:
            logger.info("Post %s: no API reading (%s)", post.publication_id, type(e).__name__)
            return None

    async def _load(self, publication_id: int) -> PostData:
        post = await self._repo.get_post(publication_id)
        if post is None:
            raise PostError("La oferta no existe")
        return post

    async def publish_draft(self, publication_id: int) -> dict:
        post = await self._load(publication_id)
        if post.status != PublicationStatus.DRAFT:
            raise PostError("La oferta no es un borrador")
        reading = None
        if self._amazon_reader is not None and post.store == "amazon" and post.asin:
            # The web shows Amazon's price and photo only from its API: read them before the post goes out.
            reading = await self._amazon_reader.read(post.asin, post.country)
        if reading is None:
            reading = await self._stored_reading(post)
        caption = caption_for(post, self._registry, self._clock(), self._site_url, reading)
        photo = await self._download(post.image_url) if post.image_url else None
        try:
            chat_id, message_id = await self._publisher.publish(caption, photo)
        except Exception as exc:
            if photo is None or not can_retry_without_photo(exc):
                raise
            logger.warning(
                "Publication %s rejected with photo (%s: %s); publishing without photo",
                publication_id,
                type(exc).__name__,
                exc,
            )
            chat_id, message_id = await self._publisher.publish(caption, None)
        await self._repo.mark_post_published(publication_id, chat_id, message_id, self._clock())
        return {"chat_id": chat_id, "message_id": message_id}

    async def sync_post(self, publication_id: int) -> dict:
        post = await self._load(publication_id)
        if post.status == PublicationStatus.DRAFT:
            raise PostError("Es un borrador: publícalo primero")
        if post.chat_id is None or post.message_id is None:
            return {"edited": False}
        try:
            await self._publisher.edit(
                post.chat_id,
                post.message_id,
                caption_for(
                    post, self._registry, self._clock(), self._site_url, await self._stored_reading(post)
                ),
            )
        except ChannelMismatchError:
            raise PostError("No se encuentra el canal del post") from None
        if post.status == PublicationStatus.ENDED:
            await self._repo.mark_post_synced(publication_id, self._clock())
        return {"edited": True}

    async def _download(self, url: str) -> bytes | None:
        try:
            return await self._image_downloader(url)
        except Exception as exc:
            logger.warning("Photo download failed for %s: %s: %s", url, type(exc).__name__, exc)
            return None
