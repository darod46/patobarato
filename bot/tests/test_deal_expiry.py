import logging
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from patobarato.models import AmazonApiReading, ApiSource, ParsedOffer, PublicationStatus
from patobarato.sources.deal_expiry import DealExpirySource
from patobarato.storage.repository import InMemoryRepository

NOW = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)


def _source():
    return ApiSource(1, "deal_expiry", "amazon", "ES", {}, 5, [], None)


async def _deal(repo, asin, published_at, store="amazon", status=PublicationStatus.ACTIVE):
    offer = ParsedOffer(
        asin=asin, country="ES", store=store, title=f"Producto {asin}", price=Decimal("9.99"),
        previous_price=None, coupon=None, hashtags=[], canonical_url=f"https://x/{asin}", product_url=f"https://x/{asin}",
    )
    source = repo.add_source(f"@c{asin}{published_at.timestamp()}")
    product_id = await repo.upsert_product(offer)
    offer_id = await repo.insert_offer(product_id, source.id, 1, offer, "raw", published_at)
    return await repo.insert_publication(
        offer_id, product_id, "ES", -1001, 5, Decimal("9.99"), "https://aff", published_at, status=status
    )


async def _reading(repo, asin, ends_at, checked_at):
    await repo.save_amazon_api_readings(
        [AmazonApiReading(asin, "ES", Decimal("9.99"), None, None, "IN_STOCK", checked_at, deal_ends_at=ends_at)]
    )


def _status(repo, pid):
    return next(p for p in repo.publications() if p["id"] == pid)["status"]


async def test_ends_the_deals_whose_promotion_is_over(caplog):
    repo = InMemoryRepository()
    over = await _deal(repo, "B0OVER0001", NOW - timedelta(hours=5))
    running = await _deal(repo, "B0RUNNING1", NOW - timedelta(hours=5))
    plain = await _deal(repo, "B0PLAIN001", NOW - timedelta(hours=5))
    await _reading(repo, "B0OVER0001", NOW - timedelta(minutes=3), NOW - timedelta(hours=2))
    await _reading(repo, "B0RUNNING1", NOW + timedelta(hours=1), NOW - timedelta(hours=2))
    await _reading(repo, "B0PLAIN001", None, NOW - timedelta(hours=2))
    with caplog.at_level(logging.INFO):
        await DealExpirySource(repo, lambda: NOW).run(_source())
    assert _status(repo, over) == PublicationStatus.ENDED
    assert _status(repo, running) == PublicationStatus.ACTIVE
    assert _status(repo, plain) == PublicationStatus.ACTIVE
    ended = next(p for p in repo.publications() if p["id"] == over)
    # The post still says the deal is on: it is left for the ended_posts runner to edit.
    assert ended["ended_at"] == NOW and ended["post_synced_at"] is None
    assert "DealExpiry: 1 chollos terminados al acabar su oferta" in caplog.text


async def test_leaves_alone_a_deal_published_after_that_promotion_or_read_again_since():
    repo = InMemoryRepository()
    ends = NOW - timedelta(hours=1)
    # Published after the promotion ended: this deal is about a later price.
    later = await _deal(repo, "B0LATER001", NOW - timedelta(minutes=30))
    await _reading(repo, "B0LATER001", ends, ends - timedelta(hours=1))
    # Read again after the end time: the reading no longer describes the promotion that ended.
    fresh = await _deal(repo, "B0FRESH001", NOW - timedelta(hours=5))
    await _reading(repo, "B0FRESH001", ends, NOW - timedelta(minutes=10))
    # Already ended, a draft and another store are never touched.
    done = await _deal(repo, "B0DONE0001", NOW - timedelta(hours=5), status=PublicationStatus.ENDED)
    await _reading(repo, "B0DONE0001", ends, ends - timedelta(hours=1))
    other = await _deal(repo, "B0OTHER001", NOW - timedelta(hours=5), store="aliexpress")
    await _reading(repo, "B0OTHER001", ends, ends - timedelta(hours=1))
    await DealExpirySource(repo, lambda: NOW).run(_source())
    assert _status(repo, later) == PublicationStatus.ACTIVE
    assert _status(repo, fresh) == PublicationStatus.ACTIVE
    assert _status(repo, done) == PublicationStatus.ENDED
    assert _status(repo, other) == PublicationStatus.ACTIVE


async def test_a_failure_is_logged_and_never_raised(caplog):
    class _Broken(InMemoryRepository):
        async def list_expired_deal_publications(self, now):
            raise RuntimeError("db down")

    with caplog.at_level(logging.WARNING):
        await DealExpirySource(_Broken(), lambda: NOW).run(_source())
    assert "DealExpiry: failed: RuntimeError" in caplog.text
