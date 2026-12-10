import asyncio
import logging
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from postgrest.exceptions import APIError
from supabase import Client

from patobarato.models import (
    AmazonApiReading,
    ProductEnrichState,
    ProductForFacets,
    AdminJob,
    AlertToNotify,
    ApiSource,
    CatalogRow,
    CouponUpsert,
    DealToCheck,
    EventPromoRow,
    EventRef,
    GuideItemToMatch,
    GuideProduct,
    GuideStoreLink,
    GuideToAnnounce,
    LastPublication,
    OfferStatus,
    ParsedOffer,
    PostData,
    ProductToCheck,
    ProductToEnrich,
    PublicationChannel,
    PublicationProduct,
    PublicationStatus,
    Source,
    TrackedProduct,
)
from patobarato.storage.repository import clean_hashtags, expired_deal, is_placeholder_title

UNIQUE_VIOLATION = "23505"
CATALOG_PAGE = 1000
CATALOG_UPDATE_CHUNK = 500  # ids travel in the URL of the update request
EXPIRY_ASIN_CHUNK = 100  # ASINs travel in the URL of the request

logger = logging.getLogger("patobarato.supabase_repo")


def _parse_timestamp(value: str) -> datetime:
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


def _money(value: Decimal | None) -> str | None:
    return None if value is None else str(value)


class SupabaseRepository:
    def __init__(self, client: Client) -> None:
        self._client = client
        self._manual_source_id: int | None = None

    async def sync_sources(self, channels: dict[str, str], country: str) -> list[Source]:
        if not channels:
            return []
        rows = [
            {"identifier": identifier, "name": name, "country": country}
            for identifier, name in channels.items()
        ]

        def run():
            self._client.table("sources").upsert(
                rows, on_conflict="type,identifier", ignore_duplicates=True
            ).execute()
            return (
                self._client.table("sources")
                .select("id, identifier, country")
                .in_("identifier", list(channels))
                .eq("active", True)
                .order("id")
                .execute()
            )

        response = await asyncio.to_thread(run)
        return [
            Source(id=row["id"], identifier=row["identifier"], country=row["country"])
            for row in response.data
        ]

    async def upsert_product(self, offer: ParsedOffer) -> int:
        row = {
            "store": offer.store,
            "country": offer.country,
            "asin": offer.asin,
            "title": offer.title,
            "url": offer.product_url,
            "updated_at": datetime.now(UTC).isoformat(),
        }

        def run():
            return (
                self._client.table("products")
                .upsert(row, on_conflict="store,country,asin")
                .execute()
            )

        response = await asyncio.to_thread(run)
        return response.data[0]["id"]

    async def find_product_id(self, store: str, country: str, asin: str) -> int | None:
        def run():
            return (
                self._client.table("products")
                .select("id")
                .eq("store", store)
                .eq("country", country)
                .eq("asin", asin)
                .limit(1)
                .execute()
            )

        response = await asyncio.to_thread(run)
        return response.data[0]["id"] if response.data else None

    async def insert_offer(
        self,
        product_id: int,
        source_id: int,
        source_message_id: int,
        offer: ParsedOffer,
        raw_text: str,
        detected_at: datetime,
    ) -> int | None:
        row = {
            "product_id": product_id,
            "source_id": source_id,
            "source_message_id": source_message_id,
            "country": offer.country,
            "price": _money(offer.price),
            "previous_price": _money(offer.previous_price),
            "currency": "EUR",
            "coupon": offer.coupon,
            "hashtags": clean_hashtags(offer.hashtags),
            "raw_text": raw_text,
            "status": OfferStatus.PENDING.value,
            "detected_at": detected_at.isoformat(),
        }

        def run():
            return self._client.table("offers").insert(row).execute()

        try:
            response = await asyncio.to_thread(run)
        except APIError as error:
            if error.code == UNIQUE_VIOLATION:
                return None
            raise
        return response.data[0]["id"]

    async def set_offer_status(self, offer_id: int, status: OfferStatus) -> None:
        def run():
            return (
                self._client.table("offers")
                .update({"status": status.value})
                .eq("id", offer_id)
                .execute()
            )

        await asyncio.to_thread(run)

    async def set_product_image(self, product_id: int, image_url: str) -> None:
        def run():
            return (
                self._client.table("products")
                .update(
                    {
                        "image_url": image_url,
                        "updated_at": datetime.now(UTC).isoformat(),
                    }
                )
                .eq("id", product_id)
                .execute()
            )

        await asyncio.to_thread(run)

    async def get_products_without_image(self) -> list[tuple[int, str, str, str, str]]:
        def run():
            return (
                self._client.table("products")
                .select("id, asin, country, store, url")
                .is_("image_url", "null")
                .order("id")
                .execute()
            )

        response = await asyncio.to_thread(run)
        return [
            (row["id"], row["asin"], row["country"], row["store"], row.get("url") or "")
            for row in response.data
        ]

    async def get_last_publication(
        self, product_id: int, country: str, channel: PublicationChannel | None = None
    ) -> LastPublication | None:
        def run():
            query = (
                self._client.table("publications")
                .select("published_price::text, published_at, status")
                .eq("product_id", product_id)
                .eq("country", country)
                .neq("status", PublicationStatus.DRAFT.value)
            )
            if channel is not None:
                query = query.eq("channel", channel)
            return query.order("published_at", desc=True).limit(1).execute()

        response = await asyncio.to_thread(run)
        if not response.data:
            return None
        row = response.data[0]
        return LastPublication(
            published_price=Decimal(row["published_price"]),
            published_at=_parse_timestamp(row["published_at"]),
            status=PublicationStatus(row["status"]),
        )

    async def insert_publication(
        self,
        offer_id: int,
        product_id: int,
        country: str,
        chat_id: int | None,
        message_id: int | None,
        published_price: Decimal,
        affiliate_url: str,
        published_at: datetime,
        channel: PublicationChannel = "telegram",
        price_before_coupon: bool = False,
        status: PublicationStatus = PublicationStatus.ACTIVE,
    ) -> int:
        row = {
            "offer_id": offer_id,
            "product_id": product_id,
            "country": country,
            "channel": channel,
            "published_price": str(published_price),
            "affiliate_url": affiliate_url,
            "status": status.value,
            "published_at": published_at.isoformat(),
        }
        if chat_id is not None:
            row["chat_id"] = chat_id
        if message_id is not None:
            row["message_id"] = message_id
        if price_before_coupon:  # the column defaults to false
            row["price_before_coupon"] = True

        def run():
            return self._client.table("publications").insert(row).execute()

        response = await asyncio.to_thread(run)
        return response.data[0]["id"]

    async def get_post(self, publication_id: int) -> PostData | None:
        def run():
            return (
                self._client.table("publications")
                .select(
                    "id, offer_id, product_id, status, chat_id, message_id, country, published_at, "
                    "published_price::text, price_before_coupon, affiliate_url, "
                    "offers(previous_price::text, coupon, hashtags), "
                    "products(title, store, image_url, asin, slug, tagline)"
                )
                .eq("id", publication_id)
                .limit(1)
                .execute()
            )

        response = await asyncio.to_thread(run)
        if not response.data:
            return None
        row = response.data[0]
        offer, product = row["offers"], row["products"]
        previous = offer["previous_price"]
        return PostData(
            publication_id=row["id"],
            offer_id=row["offer_id"],
            product_id=row["product_id"],
            status=PublicationStatus(row["status"]),
            chat_id=row["chat_id"],
            message_id=row["message_id"],
            title=product["title"],
            price=Decimal(row["published_price"]),
            previous_price=Decimal(previous) if previous is not None else None,
            coupon=offer["coupon"],
            hashtags=offer["hashtags"] or [],
            price_before_coupon=bool(row["price_before_coupon"]),
            affiliate_url=row["affiliate_url"],
            store=product["store"],
            country=row["country"],
            image_url=product["image_url"],
            published_at=_parse_timestamp(row["published_at"]) if row.get("published_at") else None,
            asin=product.get("asin") or "",
            slug=product.get("slug"),
            tagline=product.get("tagline") or None,
        )

    async def get_product_slug(self, product_id: int) -> str | None:
        def run():
            return (
                self._client.table("products").select("slug").eq("id", product_id).limit(1).execute()
            )

        response = await asyncio.to_thread(run)
        return response.data[0]["slug"] if response.data else None

    async def log_alert_request(
        self, telegram_id: int, product_id: int, price: Decimal | None, now: datetime
    ) -> None:
        row = {
            "telegram_id": telegram_id,
            "product_id": product_id,
            "price": _money(price),
            "created_at": now.isoformat(),
        }

        def run():
            self._client.table("alert_requests").insert(row).execute()

        await asyncio.to_thread(run)

    async def mark_alert_request_followed(self, telegram_id: int, product_id: int, now: datetime) -> None:
        def run():
            (
                self._client.table("alert_requests")
                .update({"followed_at": now.isoformat()})
                .eq("telegram_id", telegram_id)
                .eq("product_id", product_id)
                .is_("followed_at", "null")
                .execute()
            )

        await asyncio.to_thread(run)

    async def get_product_title(self, product_id: int) -> str | None:
        def run():
            return (
                self._client.table("products").select("title").eq("id", product_id).limit(1).execute()
            )

        response = await asyncio.to_thread(run)
        return (response.data[0].get("title") or None) if response.data else None

    async def delete_publication(self, publication_id: int) -> None:
        def run():
            return self._client.table("publications").delete().eq("id", publication_id).execute()

        await asyncio.to_thread(run)

    async def mark_post_published(
        self, publication_id: int, chat_id: int, message_id: int, published_at: datetime
    ) -> None:
        def run():
            updated = (
                self._client.table("publications")
                .update(
                    {
                        "channel": "telegram",
                        "chat_id": chat_id,
                        "message_id": message_id,
                        "published_at": published_at.isoformat(),
                        "status": PublicationStatus.ACTIVE.value,
                    }
                )
                .eq("id", publication_id)
                .execute()
            )
            for row in updated.data:
                self._client.table("offers").update(
                    {"status": OfferStatus.PUBLISHED.value}
                ).eq("id", row["offer_id"]).execute()

        await asyncio.to_thread(run)

    async def manual_source_id(self) -> int:
        if self._manual_source_id is None:

            def run():
                return (
                    self._client.table("sources")
                    .select("id")
                    .eq("type", "manual")
                    .eq("identifier", "admin")
                    .limit(1)
                    .execute()
                )

            response = await asyncio.to_thread(run)
            if not response.data:
                raise RuntimeError(
                    "No manual source (type='manual', identifier='admin') in sources; "
                    "apply the admin migration"
                )
            self._manual_source_id = response.data[0]["id"]
        return self._manual_source_id

    async def claim_jobs(self, limit: int) -> list[AdminJob]:
        def run():
            pending = (
                self._client.table("admin_jobs")
                .select("id")
                .eq("status", "pending")
                .order("id")
                .limit(limit)
                .execute()
            )
            claimed = []
            for row in pending.data:
                updated = (
                    self._client.table("admin_jobs")
                    .update({"status": "running"})
                    .eq("id", row["id"])
                    .eq("status", "pending")
                    .execute()
                )
                claimed.extend(updated.data)
            return claimed

        rows = await asyncio.to_thread(run)
        return [AdminJob(id=r["id"], type=r["type"], payload=r["payload"] or {}) for r in rows]

    async def finish_job(
        self, job_id: int, *, result: dict | None = None, error: str | None = None
    ) -> None:
        def run():
            return (
                self._client.table("admin_jobs")
                .update(
                    {
                        "status": "done" if error is None else "error",
                        "result": result,
                        "error": error,
                    }
                )
                .eq("id", job_id)
                .execute()
            )

        await asyncio.to_thread(run)

    async def fail_running_jobs(self, error: str) -> int:
        def run():
            return (
                self._client.table("admin_jobs")
                .update({"status": "error", "error": error})
                .eq("status", "running")
                .execute()
            )

        response = await asyncio.to_thread(run)
        return len(response.data)

    async def add_admin_user(self, user_id: str, email: str) -> None:
        def run():
            return (
                self._client.table("admin_users")
                .upsert(
                    {"user_id": user_id, "email": email, "is_owner": False},
                    on_conflict="user_id",
                )
                .execute()
            )

        await asyncio.to_thread(run)

    async def owner_ids(self) -> list[str]:
        def run():
            return (
                self._client.table("admin_users")
                .select("user_id")
                .eq("is_owner", True)
                .execute()
            )

        response = await asyncio.to_thread(run)
        return [r["user_id"] for r in response.data]

    async def list_api_sources(self) -> list[ApiSource]:
        def run():
            return (
                self._client.table("sources")
                .select(
                    "id, type, identifier, country, config, every_minutes, "
                    "hashtags, last_run_at"
                )
                .eq("active", True)
                .neq("type", "telegram_channel")
                .order("id")
                .execute()
            )

        response = await asyncio.to_thread(run)
        return [
            ApiSource(
                id=row["id"],
                type=row["type"],
                identifier=row["identifier"],
                country=row["country"],
                config=row["config"] or {},
                every_minutes=row["every_minutes"],
                hashtags=row["hashtags"] or [],
                last_run_at=(
                    _parse_timestamp(row["last_run_at"]) if row["last_run_at"] else None
                ),
            )
            for row in response.data
        ]

    async def mark_source_run(
        self, source_id: int, ran_at: datetime, error: str | None
    ) -> None:
        def run():
            return (
                self._client.table("sources")
                .update({"last_run_at": ran_at.isoformat(), "last_error": error})
                .eq("id", source_id)
                .execute()
            )

        await asyncio.to_thread(run)

    async def upsert_coupon(self, c: CouponUpsert) -> int:
        row = {
            "store": c.store,
            "code": c.code,
            "title": c.title,
            "conditions": c.conditions,
            "url": c.url,
            "expires_at": c.expires_at.isoformat() if c.expires_at else None,
            "active": True,
        }
        if c.starts_at is not None:  # otherwise the column default (now()) applies
            row["starts_at"] = c.starts_at.isoformat()
        for column in ("discount_amount", "discount_pct", "min_purchase"):
            value = getattr(c, column)
            if value is not None:
                row[column] = str(value)

        def run() -> int:
            # Select-then-write: PostgREST on_conflict cannot target the partial unique index.
            existing = (
                self._client.table("coupons")
                .select("id")
                .eq("source_id", c.source_id)
                .eq("external_id", c.external_id)
                .limit(1)
                .execute()
            )
            if existing.data:
                coupon_id = existing.data[0]["id"]
                self._client.table("coupons").update(row).eq("id", coupon_id).execute()
                return coupon_id
            inserted = (
                self._client.table("coupons")
                .insert({**row, "source_id": c.source_id, "external_id": c.external_id})
                .execute()
            )
            return inserted.data[0]["id"]

        return await asyncio.to_thread(run)

    async def deactivate_coupons_not_in(
        self, source_id: int, external_ids: set[str]
    ) -> int:
        """Deactivates the source's coupons missing from ``external_ids``; returns how many.

        An EMPTY ``external_ids`` deactivates every active coupon of the source, so
        never call it after a FAILED fetch (an empty but successful fetch is fine:
        it means everything expired).
        """

        def run():
            query = (
                self._client.table("coupons")
                .update({"active": False})
                .eq("source_id", source_id)
                .eq("active", True)
            )
            if external_ids:
                query = query.not_.in_("external_id", sorted(external_ids))
            return query.execute()

        response = await asyncio.to_thread(run)
        return len(response.data)

    _MATCH_COLUMNS = {"aliexpress": "aliexpress_checked_at"}

    async def list_guide_items_to_match(
        self, store: str, checked_before: datetime, limit: int
    ) -> list[GuideItemToMatch]:
        column = self._MATCH_COLUMNS[store]

        def run():
            return (
                self._client.table("guide_items")
                .select(f"id, name, {column}, guides!inner(status), guide_item_stores(store)")
                .eq("guides.status", "published")
                .or_(f"{column}.is.null,{column}.lt.{checked_before.isoformat()}")
                .order("id")
                .execute()
            )

        response = await asyncio.to_thread(run)
        out: list[GuideItemToMatch] = []
        for row in response.data:
            stores = {s["store"] for s in row.get("guide_item_stores") or []}
            if "amazon" in stores and store not in stores:
                out.append(GuideItemToMatch(item_id=int(row["id"]), name=row["name"]))
            if len(out) >= limit:
                break
        return out

    async def list_guide_store_links(
        self, store: str, checked_before: datetime, limit: int
    ) -> list[GuideStoreLink]:
        def run():
            links = (
                self._client.table("guide_item_stores")
                .select("id, guide_item_id, external_id, link_misses, guide_items!inner(name, guides!inner(status))")
                .eq("store", store)
                .eq("guide_items.guides.status", "published")
                .or_(f"link_checked_at.is.null,link_checked_at.lt.{checked_before.isoformat()}")
                .order("link_checked_at", desc=False, nullsfirst=True)
                .order("id")
                .limit(limit)
                .execute()
                .data
            )
            ids = sorted({row["external_id"] for row in links})
            prices: dict[str, Decimal] = {}
            if ids:
                # The last price the bot read for each listing (kept when a later reading fails).
                products = (
                    self._client.table("products")
                    .select("asin, product_prices(price::text)")
                    .eq("store", store)
                    .in_("asin", ids)
                    .execute()
                    .data
                )
                for product in products:
                    stored = product.get("product_prices")
                    stored = stored[0] if isinstance(stored, list) and stored else stored
                    if isinstance(stored, dict) and stored.get("price") is not None:
                        prices[product["asin"]] = Decimal(stored["price"])
            return [
                GuideStoreLink(
                    id=int(row["id"]),
                    item_id=int(row["guide_item_id"]),
                    name=row["guide_items"]["name"],
                    external_id=row["external_id"],
                    misses=int(row.get("link_misses") or 0),
                    last_price=prices.get(row["external_id"]),
                )
                for row in links
            ]

        return await asyncio.to_thread(run)

    async def record_guide_link_check(
        self, link_id: int, now: datetime, misses: int, unavailable: bool
    ) -> None:
        row = {
            "link_checked_at": now.isoformat(),
            "link_misses": misses,
            "unavailable_at": now.isoformat() if unavailable else None,
        }

        def run():
            self._client.table("guide_item_stores").update(row).eq("id", link_id).execute()

        await asyncio.to_thread(run)

    async def relink_guide_store(self, link_id: int, external_id: str, url: str, now: datetime) -> None:
        row = {
            "external_id": external_id,
            "url": url,
            "link_checked_at": now.isoformat(),
            "link_misses": 0,
            "unavailable_at": None,
        }

        def run():
            self._client.table("guide_item_stores").update(row).eq("id", link_id).execute()

        await asyncio.to_thread(run)

    async def add_guide_item_store(
        self, item_id: int, store: str, external_id: str, url: str, note: str | None
    ) -> None:
        def run():
            existing = (
                self._client.table("guide_item_stores")
                .select("position")
                .eq("guide_item_id", item_id)
                .order("position", desc=True)
                .limit(1)
                .execute()
            )
            position = (existing.data[0]["position"] + 1) if existing.data else 0
            return (
                self._client.table("guide_item_stores")
                .upsert(
                    {
                        "guide_item_id": item_id,
                        "store": store,
                        "external_id": external_id,
                        "url": url,
                        "note": note,
                        "position": position,
                    },
                    on_conflict="guide_item_id,store",
                )
                .execute()
            )

        await asyncio.to_thread(run)

    async def mark_guide_item_match_checked(self, item_id: int, store: str, at: datetime) -> None:
        column = self._MATCH_COLUMNS[store]

        def run():
            return self._client.table("guide_items").update({column: at.isoformat()}).eq("id", item_id).execute()

        await asyncio.to_thread(run)

    async def list_guide_products(self) -> list[GuideProduct]:
        def run():
            return (
                self._client.table("guide_item_stores")
                .select(
                    "store, external_id, url, guide_items!inner(name, image_url, guides!inner(status, published_at))"
                )
                .eq("guide_items.guides.status", "published")
                .order("store")
                .order("external_id")
                .order("guide_item_id")
                .execute()
            )

        from patobarato.core import (
            pipeline,  # lazy: pipeline imports the repository module
        )

        response = await asyncio.to_thread(run)
        horizon = pipeline.utcnow() + timedelta(days=7)
        unique: dict[tuple[str, str], GuideProduct] = {}
        for row in response.data:
            item = row["guide_items"]
            raw_published_at = (item.get("guides") or {}).get("published_at")
            if raw_published_at:
                published_at = datetime.fromisoformat(raw_published_at.replace("Z", "+00:00"))
                if published_at.tzinfo is None:
                    published_at = published_at.replace(tzinfo=UTC)
                if published_at > horizon:
                    continue
            unique.setdefault(
                (row["store"], row["external_id"]),
                GuideProduct(
                    store=row["store"],
                    external_id=row["external_id"],
                    url=row["url"],
                    name=item["name"],
                    image_url=item.get("image_url"),
                ),
            )
        return [unique[key] for key in sorted(unique)]

    async def upsert_product_price(
        self,
        product_id: int,
        *,
        checked_at: datetime,
        price: Decimal | None = None,
        previous_price: Decimal | None = None,
        currency: str = "EUR",
        error: str | None = None,
        affiliate_url: str | None = None,
    ) -> None:
        def run():
            if error is not None:
                # Only these columns: the upsert merge leaves the stored price untouched.
                row = {
                    "product_id": product_id,
                    "checked_at": checked_at.isoformat(),
                    "error": error,
                }
                if affiliate_url is not None:
                    row["affiliate_url"] = affiliate_url
                return (
                    self._client.table("product_prices")
                    .upsert(row, on_conflict="product_id")
                    .execute()
                )
            row = {
                "product_id": product_id,
                "price": _money(price),
                "previous_price": _money(previous_price),
                "currency": currency,
                "checked_at": checked_at.isoformat(),
                "error": None,
                "affiliate_url": affiliate_url,
            }
            return (
                self._client.table("product_prices")
                .upsert(row, on_conflict="product_id")
                .execute()
            )

        await asyncio.to_thread(run)

    async def upsert_catalog_products(self, rows: list[CatalogRow]) -> None:
        if not rows:
            return
        now = datetime.now(UTC).isoformat()
        payload = [
            {
                "store": r.store,
                "external_id": r.external_id,
                "title": r.title,
                "description": r.description,
                "brand": r.brand,
                "gtin": r.gtin,
                "category": r.category,
                "price": _money(r.price),
                "sale_price": _money(r.sale_price),
                "currency": r.currency,
                "in_stock": r.in_stock,
                "image_url": r.image_url,
                "url": r.url,
                "affiliate_url": r.affiliate_url,
                "feed_updated_at": r.feed_updated_at.isoformat() if r.feed_updated_at else None,
                "updated_at": now,
            }
            for r in rows
        ]

        def run():
            self._client.table("catalog_products").upsert(
                payload, on_conflict="store,external_id"
            ).execute()

        await asyncio.to_thread(run)

    async def list_events_with_promo(self) -> list[EventRef]:
        def run():
            return (
                self._client.table("events")
                .select("id, slug, aliexpress_promo")
                .not_.is_("aliexpress_promo", "null")
                .neq("aliexpress_promo", "")
                .order("id")
                .execute()
            )

        result = await asyncio.to_thread(run)
        return [
            EventRef(r["id"], r["slug"], r["aliexpress_promo"]) for r in result.data or []
        ]

    async def replace_event_promos(self, event_id: int, rows: list[EventPromoRow]) -> None:
        synced_at = datetime.now(UTC).isoformat()
        payload = [
            {
                "event_id": event_id,
                "external_id": r.external_id,
                "title": r.title,
                "price": _money(r.price),
                "original_price": _money(r.original_price),
                "currency": r.currency,
                "image_url": r.image_url,
                "affiliate_url": r.affiliate_url,
                "position": r.position,
                "synced_at": synced_at,
            }
            for r in rows
        ]

        def run():
            self._client.table("event_promos").delete().eq("event_id", event_id).execute()
            if payload:
                self._client.table("event_promos").insert(payload).execute()

        await asyncio.to_thread(run)

    async def mark_catalog_out_of_stock(self, store: str, seen_ids: set[str]) -> int:
        if not seen_ids:
            logger.warning("Catalog: empty feed for %s; nothing marked out of stock", store)
            return 0

        def run() -> int:
            in_stock: list[str] = []
            start = 0
            while True:
                page = (
                    self._client.table("catalog_products")
                    .select("external_id")
                    .eq("store", store)
                    .eq("in_stock", True)
                    .order("external_id")
                    .range(start, start + CATALOG_PAGE - 1)
                    .execute()
                    .data
                )
                in_stock.extend(row["external_id"] for row in page)
                if len(page) < CATALOG_PAGE:
                    break
                start += CATALOG_PAGE
            missing = sorted(set(in_stock) - seen_ids)
            updated = 0
            for i in range(0, len(missing), CATALOG_UPDATE_CHUNK):
                chunk = missing[i : i + CATALOG_UPDATE_CHUNK]
                response = (
                    self._client.table("catalog_products")
                    .update({"in_stock": False})
                    .eq("store", store)
                    .in_("external_id", chunk)
                    .execute()
                )
                updated += len(response.data)
            return updated

        return await asyncio.to_thread(run)

    async def record_feed_run(
        self,
        store: str,
        advertiser_id: int,
        ran_at: datetime,
        products: int,
        error: str | None,
    ) -> None:
        def run():
            self._client.table("catalog_feeds").upsert(
                {
                    "store": store,
                    "advertiser_id": advertiser_id,
                    "last_run_at": ran_at.isoformat(),
                    "products": products,
                    "last_error": error,
                },
                on_conflict="store,advertiser_id",
            ).execute()

        await asyncio.to_thread(run)

    async def products_to_enrich(self, limit: int) -> list[ProductToEnrich]:
        def run():
            return (
                self._client.table("products")
                .select("id, title, enrich_attempts, publications!inner(id)")
                .is_("description", "null")
                .eq("description_manual", False)
                .lt("enrich_attempts", 3)
                .neq("publications.status", "draft")
                .order("id", desc=True)
                .limit(limit)
                .limit(1, foreign_table="publications")
                .execute()
            )

        response = await asyncio.to_thread(run)
        return [
            ProductToEnrich(r["id"], r["title"] or "", r["enrich_attempts"] or 0)
            for r in response.data or []
        ]

    async def save_product_text(
        self,
        product_id: int,
        description: str,
        category: str,
        at: datetime,
        short_title: str | None = None,
        *,
        force: bool = False,
    ) -> None:
        row = {"description": description, "category": category, "enriched_at": at.isoformat()}
        if short_title:
            row["short_title"] = short_title
        if force:
            row["description_manual"] = False

        def run():
            query = self._client.table("products").update(row).eq("id", product_id)
            if not force:
                query = query.eq("description_manual", False)
            query.execute()

        await asyncio.to_thread(run)

    async def publication_product(self, publication_id: int) -> PublicationProduct | None:
        def run():
            return (
                self._client.table("publications")
                .select("product_id, products(title, description_manual)")
                .eq("id", publication_id)
                .limit(1)
                .execute()
            )

        response = await asyncio.to_thread(run)
        if not response.data:
            return None
        row = response.data[0]
        product = row.get("products") or {}
        return PublicationProduct(
            row["product_id"], product.get("title") or "", bool(product.get("description_manual"))
        )

    async def record_enrich_failure(self, product_id: int, attempts: int) -> None:
        def run():
            self._client.table("products").update({"enrich_attempts": attempts}).eq(
                "id", product_id
            ).execute()

        await asyncio.to_thread(run)

    async def products_for_facets(self, limit: int, since: datetime) -> list[ProductForFacets]:
        def run():
            return (
                self._client.table("products")
                .select("id, title, description, facets_attempts, publications!inner(id)")
                .not_.is_("description", "null")
                .is_("facets_at", "null")
                .lt("facets_attempts", 3)
                .neq("publications.status", "draft")
                .gte("publications.published_at", since.isoformat())
                .order("id", desc=True)
                .limit(limit)
                .limit(1, foreign_table="publications")
                .execute()
            )

        response = await asyncio.to_thread(run)
        return [
            ProductForFacets(r["id"], r["title"] or "", r.get("description"), r["facets_attempts"] or 0)
            for r in response.data or []
        ]

    async def save_product_facets(self, product_id: int, facets, at: datetime) -> None:
        row = {
            "product_type": facets.product_type,
            "model": facets.model,
            "buy_notes": {"for": facets.for_whom, "not_for": facets.not_for, "check": facets.check},
            "facets_at": at.isoformat(),
        }
        # A brand already known (a store feed gave it) is kept when the title gives none.
        if facets.brand is not None:
            row["brand"] = facets.brand

        def run():
            self._client.table("products").update(row).eq("id", product_id).execute()

        await asyncio.to_thread(run)

    async def record_facets_failure(self, product_id: int, attempts: int) -> None:
        def run():
            self._client.table("products").update({"facets_attempts": attempts}).eq(
                "id", product_id
            ).execute()

        await asyncio.to_thread(run)

    async def product_tagline(self, product_id: int) -> str | None:
        def run():
            return (
                self._client.table("products").select("tagline").eq("id", product_id).limit(1).execute()
            )

        response = await asyncio.to_thread(run)
        return (response.data[0].get("tagline") or None) if response.data else None

    async def product_enrich_state(self, product_id: int) -> ProductEnrichState:
        def run():
            return (
                self._client.table("products")
                .select("description, facets_at, tagline")
                .eq("id", product_id)
                .limit(1)
                .execute()
            )

        response = await asyncio.to_thread(run)
        row = response.data[0] if response.data else {}
        return ProductEnrichState(
            description=row.get("description") or None,
            has_facets=row.get("facets_at") is not None,
            tagline=row.get("tagline") or None,
        )

    async def set_product_tagline(self, product_id: int, tagline: str) -> None:
        def run():
            self._client.table("products").update({"tagline": tagline}).eq("id", product_id).execute()

        await asyncio.to_thread(run)

    # --- Price alerts (@patobaratobot) ---

    async def upsert_alert_user(
        self, telegram_id: int, chat_id: int, username: str | None, first_name: str | None
    ) -> None:
        row = {
            "telegram_id": telegram_id,
            "chat_id": chat_id,
            "username": username,
            "first_name": first_name,
            "blocked_at": None,
        }

        def run():
            self._client.table("alert_users").upsert(row, on_conflict="telegram_id").execute()

        await asyncio.to_thread(run)

    async def list_user_alerts(self, telegram_id: int) -> list[TrackedProduct]:
        def run():
            return (
                self._client.table("price_alerts")
                .select(
                    "id, product_id, baseline_price, "
                    "products(store, asin, title, short_title, slug, product_prices(price))"
                )
                .eq("telegram_id", telegram_id)
                .order("created_at")
                .execute()
            )

        response = await asyncio.to_thread(run)
        items = []
        for r in response.data or []:
            product = r.get("products") or {}
            prices = _one(product.get("product_prices"))
            items.append(
                TrackedProduct(
                    alert_id=r["id"],
                    product_id=r["product_id"],
                    store=product.get("store") or "",
                    asin=product.get("asin") or "",
                    title=product.get("short_title") or product.get("title") or "",
                    slug=product.get("slug"),
                    price=_decimal_or_none(prices.get("price")),
                    baseline_price=_decimal_or_none(r["baseline_price"]),
                )
            )
        return items

    async def set_alert_baseline(self, alert_id: int, price: Decimal) -> None:
        def run():
            self._client.table("price_alerts").update(
                {"baseline_price": _money(price), "initial_price": _money(price)}
            ).eq("id", alert_id).is_("baseline_price", "null").execute()

        await asyncio.to_thread(run)

    async def update_product_title(self, product_id: int, title: str) -> None:
        def run():
            self._client.table("products").update({"title": title}).eq("id", product_id).execute()

        await asyncio.to_thread(run)

    async def add_price_alert(
        self, telegram_id: int, product_id: int, price: Decimal | None
    ) -> bool:
        row = {
            "telegram_id": telegram_id,
            "product_id": product_id,
            "initial_price": _money(price),
            "baseline_price": _money(price),
        }

        def run():
            try:
                self._client.table("price_alerts").insert(row).execute()
                return True
            except APIError as e:
                if getattr(e, "code", None) == "23505":  # already following it
                    return False
                raise

        return await asyncio.to_thread(run)

    async def delete_price_alert(self, telegram_id: int, alert_id: int) -> None:
        def run():
            self._client.table("price_alerts").delete().eq("id", alert_id).eq(
                "telegram_id", telegram_id
            ).execute()

        await asyncio.to_thread(run)

    async def products_to_check(self, checked_before: datetime, limit: int) -> list[ProductToCheck]:
        def run():
            return (
                self._client.table("price_alerts")
                .select(
                    "product_id, products(store, asin, country, url, title, short_title, slug, "
                    "product_prices(checked_at, price, affiliate_url))"
                )
                .execute()
            )

        response = await asyncio.to_thread(run)
        due: dict[int, tuple[str, ProductToCheck]] = {}
        for r in response.data or []:
            product = r.get("products") or {}
            prices = _one(product.get("product_prices"))
            checked = prices.get("checked_at") or ""
            fresh = checked and datetime.fromisoformat(checked) >= checked_before
            if fresh and prices.get("price") is not None:
                continue
            due[r["product_id"]] = (
                checked,
                ProductToCheck(
                    product_id=r["product_id"],
                    store=product.get("store") or "",
                    asin=product.get("asin") or "",
                    country=product.get("country") or "ES",
                    url=product.get("url") or "",
                    title=product.get("short_title") or product.get("title") or "",
                    slug=product.get("slug"),
                    affiliate_url=prices.get("affiliate_url"),
                    needs_title=is_placeholder_title(product.get("title") or ""),
                ),
            )
        ordered = sorted(due.values(), key=lambda d: d[0])  # never checked ("") first
        return [p for _, p in ordered[:limit]]

    async def alerts_for_product(self, product_id: int) -> list[AlertToNotify]:
        def run():
            return (
                self._client.table("price_alerts")
                .select("id, telegram_id, baseline_price, alert_users!inner(chat_id, blocked_at)")
                .eq("product_id", product_id)
                .is_("alert_users.blocked_at", "null")
                .order("id")
                .execute()
            )

        response = await asyncio.to_thread(run)
        return [
            AlertToNotify(
                alert_id=r["id"],
                telegram_id=r["telegram_id"],
                chat_id=_one(r.get("alert_users"))["chat_id"],
                baseline_price=_decimal_or_none(r["baseline_price"]),
            )
            for r in response.data or []
        ]

    async def set_alert_notified(self, alert_id: int, price: Decimal, at: datetime) -> None:
        def run():
            self._client.table("price_alerts").update(
                {"baseline_price": _money(price), "last_notified_at": at.isoformat()}
            ).eq("id", alert_id).execute()

        await asyncio.to_thread(run)

    async def mark_alert_user_blocked(self, telegram_id: int, at: datetime) -> None:
        def run():
            self._client.table("alert_users").update({"blocked_at": at.isoformat()}).eq(
                "telegram_id", telegram_id
            ).execute()

        await asyncio.to_thread(run)

    async def upsert_channel_stats(self, members: int, checked_at: datetime) -> None:
        def run():
            self._client.table("channel_stats").upsert(
                {"id": 1, "members": members, "checked_at": checked_at.isoformat()}
            ).execute()

        await asyncio.to_thread(run)

    async def list_amazon_api_asins(self, country: str) -> list[str]:
        def run():
            asins: list[str] = []
            start = 0
            while True:
                page = (
                    self._client.table("amazon_api_asins")
                    .select("asin")
                    .eq("country", country)
                    .order("asin")
                    .range(start, start + CATALOG_PAGE - 1)
                    .execute()
                    .data
                )
                asins.extend(row["asin"] for row in page)
                if len(page) < CATALOG_PAGE:
                    return asins
                start += CATALOG_PAGE

        return await asyncio.to_thread(run)

    async def save_amazon_api_readings(self, readings: list[AmazonApiReading]) -> None:
        if not readings:
            return
        rows = [
            {
                "asin": r.asin,
                "country": r.country,
                "price": str(r.price) if r.price is not None else None,
                "previous_price": str(r.previous_price) if r.previous_price is not None else None,
                "image_url": r.image_url,
                "availability": r.availability,
                "checked_at": r.checked_at.isoformat(),
                "deal_ends_at": r.deal_ends_at.isoformat() if r.deal_ends_at else None,
                "deal_access": r.deal_access,
            }
            for r in readings
        ]

        def run():
            self._client.table("amazon_api_items").upsert(rows, on_conflict="asin,country").execute()

        await asyncio.to_thread(run)

    async def get_amazon_api_reading(self, asin: str, country: str) -> AmazonApiReading | None:
        def run():
            return (
                self._client.table("amazon_api_items")
                .select(
                    "asin, country, price::text, previous_price::text, image_url, availability, checked_at, "
                    "deal_ends_at, deal_access"
                )
                .eq("asin", asin)
                .eq("country", country)
                .limit(1)
                .execute()
            )

        response = await asyncio.to_thread(run)
        if not response.data:
            return None
        row = response.data[0]
        return AmazonApiReading(
            asin=row["asin"],
            country=row["country"],
            price=Decimal(row["price"]) if row.get("price") is not None else None,
            previous_price=Decimal(row["previous_price"]) if row.get("previous_price") is not None else None,
            image_url=row.get("image_url"),
            availability=row.get("availability"),
            checked_at=_parse_timestamp(row["checked_at"]),
            deal_ends_at=_parse_timestamp(row["deal_ends_at"]) if row.get("deal_ends_at") else None,
            deal_access=row.get("deal_access"),
        )

    async def list_deals_to_check(
        self, now: datetime, max_age_days: int, recheck_hours: int, limit: int
    ) -> list[DealToCheck]:
        oldest = (now - timedelta(days=max_age_days)).isoformat()
        recheck_before = (now - timedelta(hours=recheck_hours)).isoformat()

        def run():
            return (
                self._client.table("publications")
                .select(
                    "id, product_id, published_price::text, "
                    "offers!inner(coupon), products!inner(asin, url, store)"
                )
                .eq("status", "active")
                .eq("channel", "telegram")
                .eq("products.store", "amazon")
                .is_("offers.coupon", "null")
                .gt("published_at", oldest)
                .or_(f"checked_at.is.null,checked_at.lt.{recheck_before}")
                .order("checked_at", desc=False, nullsfirst=True)
                .order("published_at", desc=True)
                .limit(limit)
                .execute()
            )

        response = await asyncio.to_thread(run)
        return [
            DealToCheck(
                publication_id=row["id"],
                product_id=row["product_id"],
                asin=row["products"]["asin"],
                url=row["products"]["url"] or "",
                published_price=Decimal(row["published_price"]),
            )
            for row in response.data
        ]

    async def list_api_priced_deals_to_check(
        self,
        store: str,
        now: datetime,
        max_age_days: int,
        recheck_hours: int,
        limit: int,
        published_after: datetime | None = None,
    ) -> list[DealToCheck]:
        cutoff = now - timedelta(days=max_age_days)
        if published_after is not None:
            cutoff = max(cutoff, published_after)
        oldest = cutoff.isoformat()
        recheck_before = (now - timedelta(hours=recheck_hours)).isoformat()

        def run():
            return (
                self._client.table("publications")
                .select("id, product_id, published_price::text, products!inner(asin, url, store)")
                .eq("status", "active")
                .eq("products.store", store)
                .eq("price_before_coupon", True)
                .gt("published_at", oldest)
                .or_(f"checked_at.is.null,checked_at.lt.{recheck_before}")
                .order("checked_at", desc=False, nullsfirst=True)
                .order("published_at", desc=True)
                .limit(limit)
                .execute()
            )

        response = await asyncio.to_thread(run)
        return [
            DealToCheck(
                publication_id=row["id"],
                product_id=row["product_id"],
                asin=row["products"]["asin"],
                url=row["products"]["url"] or "",
                published_price=Decimal(row["published_price"]),
            )
            for row in response.data
        ]

    async def list_stale_deals(self, now: datetime, max_age_days: int) -> list[int]:
        oldest = (now - timedelta(days=max_age_days)).isoformat()

        def run():
            ids: list[int] = []
            start = 0
            while True:
                page = (
                    self._client.table("publications")
                    .select("id, products!inner(store)")
                    .eq("status", "active")
                    .eq("channel", "telegram")
                    .eq("products.store", "amazon")
                    .lte("published_at", oldest)
                    .order("id")
                    .range(start, start + CATALOG_PAGE - 1)
                    .execute()
                    .data
                )
                ids.extend(row["id"] for row in page)
                if len(page) < CATALOG_PAGE:
                    return ids
                start += CATALOG_PAGE

        return await asyncio.to_thread(run)

    async def end_stale_deals(self, now: datetime, max_age_days: int) -> list[int]:
        ids = await self.list_stale_deals(now, max_age_days)
        if not ids:
            return []

        def run():
            for i in range(0, len(ids), CATALOG_UPDATE_CHUNK):
                self._client.table("publications").update(
                    {
                        "status": PublicationStatus.ENDED.value,
                        "ended_at": now.isoformat(),
                        "post_synced_at": None,
                    }
                ).in_("id", ids[i : i + CATALOG_UPDATE_CHUNK]).execute()

        await asyncio.to_thread(run)
        return ids

    async def _update_publication(self, publication_id: int, values: dict) -> None:
        def run():
            self._client.table("publications").update(values).eq("id", publication_id).execute()

        await asyncio.to_thread(run)

    async def end_publication(self, publication_id: int, now: datetime) -> None:
        iso = now.isoformat()
        await self._update_publication(
            publication_id,
            {
                "status": PublicationStatus.ENDED.value,
                "ended_at": iso,
                "checked_at": iso,
                "post_synced_at": None,
            },
        )

    async def mark_checked(self, publication_id: int, now: datetime) -> None:
        await self._update_publication(publication_id, {"checked_at": now.isoformat()})

    async def list_expired_deal_publications(self, now: datetime) -> list[int]:
        # Promotions that ended in the last two days: older ones were handled long ago.
        since = (now - timedelta(days=2)).isoformat()

        def run():
            readings = (
                self._client.table("amazon_api_items")
                .select("asin, country, deal_ends_at, checked_at")
                .lte("deal_ends_at", now.isoformat())
                .gte("deal_ends_at", since)
                .order("deal_ends_at", desc=True)
                .limit(CATALOG_PAGE)
                .execute()
                .data
            )
            ended: dict[tuple[str, str], tuple[datetime, datetime]] = {}
            for r in readings:
                ended[(r["asin"], r["country"])] = (
                    _parse_timestamp(r["deal_ends_at"]),
                    _parse_timestamp(r["checked_at"]),
                )
            asins = sorted({asin for asin, _ in ended})
            ids: list[int] = []
            for i in range(0, len(asins), EXPIRY_ASIN_CHUNK):
                page = (
                    self._client.table("publications")
                    .select("id, published_at, country, products!inner(asin, store)")
                    .eq("status", PublicationStatus.ACTIVE.value)
                    .eq("products.store", "amazon")
                    .in_("products.asin", asins[i : i + EXPIRY_ASIN_CHUNK])
                    .limit(CATALOG_PAGE)
                    .execute()
                    .data
                )
                for row in page:
                    reading = ended.get((row["products"]["asin"], row["country"]))
                    if reading is None:
                        continue
                    ends_at, checked_at = reading
                    if expired_deal(ends_at, checked_at, _parse_timestamp(row["published_at"]), now):
                        ids.append(row["id"])
            return ids

        return await asyncio.to_thread(run)

    async def list_ended_posts_to_edit(self, limit: int) -> list[int]:
        def run():
            return (
                self._client.table("publications")
                .select("id")
                .eq("status", "ended")
                .not_.is_("message_id", "null")
                .is_("post_synced_at", "null")
                .order("ended_at", desc=True)
                .order("published_at", desc=True)
                .limit(limit)
                .execute()
            )

        response = await asyncio.to_thread(run)
        return [row["id"] for row in response.data]

    async def count_ended_posts_to_edit(self) -> int:
        def run():
            return (
                self._client.table("publications")
                .select("id", count="exact", head=True)
                .eq("status", "ended")
                .not_.is_("message_id", "null")
                .is_("post_synced_at", "null")
                .execute()
            )

        response = await asyncio.to_thread(run)
        return response.count or 0

    async def mark_post_synced(self, publication_id: int, now: datetime) -> None:
        await self._update_publication(publication_id, {"post_synced_at": now.isoformat()})

    async def list_guides_to_announce(self, now: datetime) -> list[GuideToAnnounce]:
        def run():
            # lte also leaves out guides without published_at.
            return (
                self._client.table("guides")
                .select("id, slug, title, subtitle")
                .eq("status", "published")
                .lte("published_at", now.isoformat())
                .is_("announced_at", "null")
                .order("published_at")
                .execute()
            )

        response = await asyncio.to_thread(run)
        return [
            GuideToAnnounce(row["id"], row["slug"], row["title"], row.get("subtitle"))
            for row in response.data
        ]

    async def last_announced_guide_message(self) -> int | None:
        def run():
            return (
                self._client.table("guides")
                .select("announce_message_id")
                .not_.is_("announce_message_id", "null")
                .order("announced_at", desc=True)
                .limit(1)
                .execute()
            )

        data = (await asyncio.to_thread(run)).data
        return data[0]["announce_message_id"] if data else None

    async def mark_guide_announced(
        self, guide_id: int, message_id: int | None, now: datetime
    ) -> None:
        def run():
            return (
                self._client.table("guides")
                .update({"announced_at": now.isoformat(), "announce_message_id": message_id})
                .eq("id", guide_id)
                .execute()
            )

        await asyncio.to_thread(run)

    async def find_catalog_product(self, store: str, url: str) -> CatalogRow | None:
        def run():
            return (
                self._client.table("catalog_products")
                .select("*")
                .eq("store", store)
                .eq("url", url)
                .eq("in_stock", True)
                .order("updated_at", desc=True)
                .limit(1)
                .execute()
            )

        data = (await asyncio.to_thread(run)).data
        if not data:
            return None
        r = data[0]
        return CatalogRow(
            store=r["store"],
            external_id=r["external_id"],
            title=r["title"],
            description=r.get("description"),
            brand=r.get("brand"),
            gtin=r.get("gtin"),
            category=r.get("category"),
            price=Decimal(str(r["price"])),
            sale_price=None if r.get("sale_price") is None else Decimal(str(r["sale_price"])),
            currency=r.get("currency") or "EUR",
            in_stock=bool(r["in_stock"]),
            image_url=r.get("image_url"),
            url=r["url"],
            affiliate_url=r["affiliate_url"],
            feed_updated_at=_parse_timestamp(r["feed_updated_at"]) if r.get("feed_updated_at") else None,
            updated_at=_parse_timestamp(r["updated_at"]) if r.get("updated_at") else None,
        )


def _one(value: object) -> dict:
    """An embedded one-to-one row: PostgREST may return it as an object, a list or null."""
    if isinstance(value, list):
        return value[0] if value else {}
    return value if isinstance(value, dict) else {}


def _decimal_or_none(value: object) -> Decimal | None:
    return None if value is None else Decimal(str(value))
