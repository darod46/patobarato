"""Queue and orchestration: turns source messages into stored and published offers."""

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from typing import Protocol

from patobarato.config import Settings
from patobarato.core.decision import decide
from patobarato.models import (
    AmazonApiReading,
    OfferStatus,
    ParsedOffer,
    PublicationStatus,
    SourceMessage,
)
from patobarato.parsing.extract import extract_offers
from patobarato.parsing.links import UrlResolver
from patobarato.parsing.title_match import titles_mismatch
from patobarato.publishing.format import format_caption
from patobarato.publishing.indexnow import IndexNowSender
from patobarato.publishing.telegram_publisher import can_retry_without_photo
from patobarato.publishing.web_links import deal_url
from patobarato.storage.repository import PLACEHOLDER_TITLES, Repository
from patobarato.stores.base import Store
from patobarato.stores.registry import StoreRegistry

logger = logging.getLogger("patobarato.pipeline")

# Minimum gap between two publications in the channel.
MIN_PUBLISH_INTERVAL_SECONDS = 3.0
# Cap on a store price fetch (offers without a text price): the worker is single.
PRICE_FETCH_TIMEOUT_SECONDS = 5.0
# Stores whose API price is before the coupons a message advertises, and whose API
# "original price" is an inflated list price (never shown as the previous price).
STORES_PRICED_BEFORE_COUPON = frozenset({"aliexpress"})


class DraftError(Exception):
    """A pasted link cannot become a draft; the message is shown to the admin."""


def with_deal_end(offer: ParsedOffer, reading: AmazonApiReading | None) -> ParsedOffer:
    """The offer with the end of the store's promotion, for the post, when Amazon's API reported one."""
    if reading is None or reading.price is None:
        return offer
    return replace(
        offer,
        deal_ends_at=reading.deal_ends_at,
        prime_only=reading.deal_access == "PRIME_EXCLUSIVE",
    )


def _no_price_message(store: Store | None) -> str:
    """Why a pasted link gave no price, in words the admin can act on."""
    reason = getattr(store, "last_failure", None) or ""
    if reason == "not in the affiliate API":
        return (
            "AliExpress no devuelve este producto en su API de afiliados: no está en el programa o no se "
            "envía a España. Prueba con otro anuncio del mismo producto"
        )
    if reason.startswith("API error"):
        return f"La API de la tienda ha fallado ({reason}). Prueba de nuevo en un rato"
    return "No he encontrado el precio en la tienda"


class AmazonReadSource(Protocol):
    """Stores what Amazon's API says about a product (price and photo for the web); never raises."""

    async def read(self, asin: str, country: str) -> AmazonApiReading | None: ...


class TaglineSource(Protocol):
    """Gives the one-line hook of a product's post; never raises (see enrich/tagline.py)."""

    async def tagline_for(self, product_id: int, title: str) -> str | None: ...


class Publisher(Protocol):
    async def publish(self, caption: str, photo: bytes | None) -> tuple[int, int]:
        """Publish the offer and return ``(chat_id, message_id)``; raise on failure."""
        ...


# Telegram-side photo lookup for (source message, canonical URL); see make_photo_provider.
PhotoProvider = Callable[[SourceMessage, str], Awaitable[bytes | None]]
# Downloads an image URL into bytes, or None (last-resort post photo).
ImageDownloader = Callable[[str], Awaitable[bytes | None]]


def utcnow() -> datetime:
    return datetime.now(UTC)


class Pipeline:
    """Processes source messages one at a time through a single worker.

    The single sequential worker is what guarantees that the same offer
    arriving from two sources is published only once.
    """

    def __init__(
        self,
        repo: Repository,
        resolver: UrlResolver,
        publisher: Publisher,
        photo_provider: PhotoProvider,
        settings: Settings,
        clock: Callable[[], datetime] = utcnow,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        monotonic: Callable[[], float] = time.monotonic,
        publish_interval_seconds: float = MIN_PUBLISH_INTERVAL_SECONDS,
        *,
        registry: StoreRegistry,
        image_downloader: ImageDownloader | None = None,
        price_fetch_timeout_seconds: float = PRICE_FETCH_TIMEOUT_SECONDS,
        indexnow: IndexNowSender | None = None,
        tagline_writer: "TaglineSource | None" = None,
        amazon_reader: "AmazonReadSource | None" = None,
    ) -> None:
        self._amazon_reader = amazon_reader
        self._indexnow = indexnow
        self._taglines = tagline_writer
        self._repo = repo
        self._resolver = resolver
        self._publisher = publisher
        self._photo_provider = photo_provider
        self._settings = settings
        self._clock = clock
        self._sleep = sleep
        self._monotonic = monotonic
        self._publish_interval = publish_interval_seconds
        self._registry = registry
        self._image_downloader = image_downloader
        self._price_fetch_timeout = price_fetch_timeout_seconds
        self._last_publish: float | None = None
        self._queue: asyncio.Queue[SourceMessage] = asyncio.Queue()

    async def submit(self, msg: SourceMessage) -> None:
        await self._queue.put(msg)

    async def run(self) -> None:
        while True:
            msg = await self._queue.get()
            try:
                await self.process(msg)
            except Exception:
                logger.exception(
                    "Failed to process message %s from source %s",
                    msg.message_id,
                    msg.source_id,
                )
            finally:
                self._queue.task_done()

    async def process(self, msg: SourceMessage) -> list[OfferStatus]:
        offers = await extract_offers(msg, self._resolver, self._registry)
        if len(offers) != 1 and msg.attached_photo is not None:
            # One attached photo cannot tell which of several products it shows.
            msg = replace(msg, attached_photo=None)
        statuses: list[OfferStatus] = []
        for offer in offers:
            status = await self._process_offer(msg, offer)
            if status is not None:
                statuses.append(status)
        return statuses

    async def _process_offer(
        self, msg: SourceMessage, offer: ParsedOffer
    ) -> OfferStatus | None:
        store_title: str | None = None
        if offer.price is None and not self._is_stale(msg):
            offer, store_title = await self._with_store_price(offer)
        product_id = await self._repo.upsert_product(offer)
        offer_id = await self._repo.insert_offer(
            product_id,
            msg.source_id,
            msg.message_id,
            offer,
            msg.text,
            msg.received_at,
        )
        if offer_id is None:
            return None
        if store_title is not None and titles_mismatch(offer.title, store_title):
            # The link points at another product (a channel error): its price is not this one.
            logger.warning(
                "Title mismatch store=%s product=%s message=%r store=%r — not published",
                offer.store,
                offer.asin,
                offer.title,
                store_title,
            )
            await self._repo.set_offer_status(offer_id, OfferStatus.SKIPPED_MISMATCH)
            return OfferStatus.SKIPPED_MISMATCH

        last = await self._repo.get_last_publication(
            product_id, offer.country, channel="telegram"
        )
        status = decide(
            offer.price,
            msg.received_at,
            last,
            self._clock(),
            timedelta(days=self._settings.republish_after_days),
            timedelta(minutes=self._settings.stale_after_minutes),
        )
        if status == OfferStatus.PUBLISHED:
            status = await self._publish(msg, offer, offer_id, product_id)
            if status == OfferStatus.PUBLISHED:
                return status  # _publish already stored it
        await self._repo.set_offer_status(offer_id, status)
        return status

    async def create_draft(self, url: str, job_id: int) -> int:
        """Stores a draft publication for a pasted product link and returns its id.

        Skips the duplicate/worth-it decision and never publishes. Nothing is
        written until the price and the affiliate link are known.
        """
        msg = SourceMessage(
            source_id=await self._repo.manual_source_id(),
            message_id=job_id,
            text=url,
            urls=[url],
            hashtags=[],
            received_at=self._clock(),
        )
        offers = await extract_offers(msg, self._resolver, self._registry)
        if not offers:
            raise DraftError("No reconozco la tienda de ese enlace")
        offer = offers[0]
        store_title = None
        if offer.price is None:
            # A pasted link has no text: the store page gives the price and the product's name.
            offer, store_title = await self._with_store_price(offer, listing=True)
        if not offer.title.strip():
            offer = replace(offer, title=(store_title or "").strip()[:300] or PLACEHOLDER_TITLES.get(offer.store, "Producto"))
        price = offer.price
        if price is None:
            raise DraftError(_no_price_message(self._registry.get(offer.store)))
        store = self._registry.get(offer.store)
        if store is None:  # extract_offers only yields registered stores
            raise DraftError("No reconozco la tienda de ese enlace")
        affiliate_url = await self._affiliate_url(offer, store)
        if affiliate_url is None:
            raise DraftError("No se pudo generar el enlace de afiliado")

        product_id = await self._repo.upsert_product(offer)
        offer_id = await self._repo.insert_offer(
            product_id, msg.source_id, msg.message_id, offer, msg.text, msg.received_at
        )
        if offer_id is None:
            raise DraftError("Este enlace ya se procesó")
        publication_id = await self._repo.insert_publication(
            offer_id,
            product_id,
            offer.country,
            None,
            None,
            price,
            affiliate_url,
            self._clock(),
            price_before_coupon=offer.price_before_coupon,
            status=PublicationStatus.DRAFT,
        )
        await self._repo.set_offer_status(offer_id, OfferStatus.PENDING)
        image_url = offer.image_url or await self._find_image(offer, store)
        if image_url:
            try:
                await self._repo.set_product_image(product_id, image_url)
            except Exception:
                logger.error("Image store failed for %s", offer.asin, exc_info=True)
        return publication_id

    async def _publish(
        self, msg: SourceMessage, offer: ParsedOffer, offer_id: int, product_id: int
    ) -> OfferStatus:
        if offer.price is None:  # decide() never publishes without a price
            return OfferStatus.SKIPPED_NO_PRICE
        store = self._registry.get(offer.store)
        if store is None:  # extract_offers only yields registered stores
            logger.error("No store %s for offer %s", offer.store, offer_id)
            return OfferStatus.PUBLISH_FAILED
        # Never publish without a monetised link: resolve it before any other work.
        affiliate_url = await self._affiliate_url(offer, store)
        if affiliate_url is None:
            logger.warning(
                "affiliate=missing store=%s product=%s — not published", offer.store, offer.asin
            )
            return OfferStatus.SKIPPED_NO_AFFILIATE
        photo = await self._get_photo(msg, offer)
        # The store's image serves as the post photo (last resort) and as the product image.
        image_url = offer.image_url
        looked_up = image_url is not None
        if photo is None and self._image_downloader is not None:
            if not looked_up:
                image_url, looked_up = await self._find_image(offer, store), True
            if image_url:
                photo = await self._download_photo(image_url)
        await self._wait_publish_slot()
        web_url = await self._web_link(offer, product_id)
        link = web_url or affiliate_url
        if self._amazon_reader is not None and offer.store == "amazon":
            # Before the post: whoever opens the deal page from Telegram finds its price and photo.
            reading = await self._amazon_reader.read(offer.asin, offer.country)
            shown = with_deal_end(offer, reading)
        else:
            shown = offer
        if self._taglines is not None:
            # Never raises nor waits long: without a line the post goes out as before.
            shown = replace(shown, tagline=await self._taglines.tagline_for(product_id, offer.title))
        caption = format_caption(shown, link, store.name, priced_at=self._clock(), web=web_url is not None)
        # A post that links to the web needs its deal page before anyone (or Telegram's link preview) can
        # open it: the publication goes in first and is removed if the post never goes out. It starts as a
        # web publication (the database requires Telegram ids on active Telegram ones) and becomes a
        # Telegram one in mark_post_published.
        early_id: int | None = None
        if web_url is not None:
            try:
                early_id = await self._repo.insert_publication(
                    offer_id,
                    product_id,
                    offer.country,
                    None,
                    None,
                    offer.price,
                    affiliate_url,
                    self._clock(),
                    channel="web",
                    price_before_coupon=offer.price_before_coupon,
                )
            except Exception:
                # Without its deal page the post's only link would be broken: do not publish.
                logger.exception("Publication insert failed for offer %s (%s)", offer_id, offer.asin)
                return OfferStatus.PUBLISH_FAILED
        try:
            try:
                chat_id, message_id = await self._publisher.publish(caption, photo)
            except Exception as exc:
                if photo is None or not can_retry_without_photo(exc):
                    raise
                logger.warning(
                    "Offer %s (%s) rejected with photo (%s: %s); publishing without photo",
                    offer_id,
                    offer.asin,
                    type(exc).__name__,
                    exc,
                )
                chat_id, message_id = await self._publisher.publish(caption, None)
        except Exception:
            logger.exception("Failed to publish offer %s (%s)", offer_id, offer.asin)
            if early_id is not None:
                await self._retry_once(
                    lambda: self._repo.delete_publication(early_id),
                    f"Publicación {early_id} sin post en el canal: bórrala a mano",
                )
            return OfferStatus.PUBLISH_FAILED
        finally:
            self._last_publish = self._monotonic()

        # The post is already live: a storage failure must not crash the worker.
        what = f"offer {offer_id} ({offer.asin}) chat_id={chat_id} message_id={message_id}"
        if early_id is not None:
            await self._retry_once(
                lambda: self._repo.mark_post_published(early_id, chat_id, message_id, self._clock()),
                f"Mensaje publicado pero sin ids en publications: {what}",
            )
        else:
            await self._retry_once(
                lambda: self._repo.insert_publication(
                    offer_id,
                    product_id,
                    offer.country,
                    chat_id,
                    message_id,
                    offer.price,
                    affiliate_url,
                    self._clock(),
                    price_before_coupon=offer.price_before_coupon,
                ),
                f"Mensaje publicado pero no registrado (publications): {what}",
            )
        await self._retry_once(
            lambda: self._repo.set_offer_status(offer_id, OfferStatus.PUBLISHED),
            f"Mensaje publicado pero no registrado (estado de la oferta): {what}",
        )
        if not looked_up:
            image_url = await self._find_image(offer, store)
        if image_url:
            try:
                await self._repo.set_product_image(product_id, image_url)
            except Exception:
                logger.error("Image store failed for %s", offer.asin, exc_info=True)
        await self._notify_indexnow(offer, product_id)
        return OfferStatus.PUBLISHED

    async def _notify_indexnow(self, offer: ParsedOffer, product_id: int) -> None:
        """Sends the new deal page (its indexable URL, without ?preview) to IndexNow; never raises."""
        if self._indexnow is None:
            return
        try:
            slug = await self._repo.get_product_slug(product_id)
        except Exception:
            logger.warning("IndexNow: slug lookup failed for %s", offer.asin)
            return
        url = deal_url(self._settings.site_url, offer.store, offer.asin, slug) if slug else None
        if url is not None:
            await self._indexnow.notify([url])

    async def _web_link(self, offer: ParsedOffer, product_id: int) -> str | None:
        """The deal page on the web for Amazon posts while AMAZON_LINKS_TO_WEB is on; otherwise None."""
        if offer.store != "amazon" or not self._settings.amazon_links_to_web:
            return None
        try:
            slug = await self._repo.get_product_slug(product_id)
        except Exception:
            logger.error("Slug lookup failed for %s", offer.asin, exc_info=True)
            return None
        return deal_url(self._settings.site_url, offer.store, offer.asin, slug, preview=True) if slug else None

    async def _find_image(self, offer: ParsedOffer, store: Store) -> str | None:
        try:
            return await store.find_image(offer.asin, offer.canonical_url)
        except Exception:
            logger.error("Image lookup failed for %s", offer.asin, exc_info=True)
            return None

    async def _download_photo(self, url: str) -> bytes | None:
        assert self._image_downloader is not None
        try:
            return await self._image_downloader(url)
        except Exception as exc:
            logger.warning("Photo download failed for %s: %s: %s", url, type(exc).__name__, exc)
            return None

    def _is_stale(self, msg: SourceMessage) -> bool:
        """A message decide() would skip anyway: no point fetching its price."""
        stale_after = timedelta(minutes=self._settings.stale_after_minutes)
        return self._clock() - msg.received_at > stale_after

    async def _with_store_price(
        self, offer: ParsedOffer, *, listing: bool = False
    ) -> tuple[ParsedOffer, str | None]:
        """Fills a price the text lacks (channels that put it in the photo) from the store.

        Also returns the store's own product title, when it reports one. ``listing`` asks stores that
        only read the title on request (Amazon) for it too.
        """
        store = self._registry.get(offer.store)
        if store is None:
            return offer, None
        fetch = getattr(store, "fetch_listing", store.fetch_price) if listing else store.fetch_price
        try:
            quote = await asyncio.wait_for(fetch(offer.asin, offer.canonical_url), self._price_fetch_timeout)
        except TimeoutError:
            logger.warning(
                "Store price for %s %s timed out after %ss",
                offer.store,
                offer.asin,
                self._price_fetch_timeout,
            )
            return offer, None
        except Exception as exc:
            logger.warning(
                "Store price for %s %s failed: %s: %s", offer.store, offer.asin, type(exc).__name__, exc
            )
            return offer, None
        if quote is None or quote.price is None:
            return offer, None
        logger.info("Price for %s %s taken from the store: %s", offer.store, offer.asin, quote.price)
        before_coupon = offer.store in STORES_PRICED_BEFORE_COUPON
        previous = offer.previous_price
        if previous is None and not before_coupon:
            previous = quote.previous_price
        offer = replace(
            offer,
            price=quote.price,
            previous_price=previous if previous is not None and previous > quote.price else None,
            image_url=offer.image_url or quote.image_url,
            price_before_coupon=before_coupon,
        )
        return offer, quote.title

    async def _affiliate_url(self, offer: ParsedOffer, store: Store) -> str | None:
        """The offer's monetised link, or None when it has none (never the plain store URL)."""
        url = offer.affiliate_url
        if not url:
            try:
                url = await store.affiliate_url(offer.canonical_url, offer.asin)
            except Exception as exc:
                # No traceback: HTTP errors may carry a signed request URL.
                logger.warning(
                    "affiliate=missing store=%s product=%s (%s: %s)",
                    offer.store,
                    offer.asin,
                    type(exc).__name__,
                    exc,
                )
                return None
        if not url or url in (offer.canonical_url, offer.product_url):
            return None  # a link equal to the product URL earns nothing
        return url

    async def _wait_publish_slot(self) -> None:
        """Keeps at least ``publish_interval_seconds`` between publications."""
        if self._last_publish is None:
            return
        wait = self._publish_interval - (self._monotonic() - self._last_publish)
        if wait > 0:
            await self._sleep(wait)

    async def _retry_once(
        self, write: Callable[[], Awaitable[object]], failure_message: str
    ) -> None:
        for attempt in (1, 2):
            try:
                await write()
                return
            except Exception:
                if attempt == 2:
                    logger.error("%s", failure_message, exc_info=True)
                else:
                    logger.warning("Storage write failed; retrying", exc_info=True)

    async def _get_photo(self, msg: SourceMessage, offer: ParsedOffer) -> bytes | None:
        try:
            return await self._photo_provider(msg, offer.canonical_url)
        except Exception:
            logger.exception("Photo lookup failed for %s", offer.canonical_url)
            return None
