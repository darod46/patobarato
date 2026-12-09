import logging
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from patobarato.models import ApiSource, ParsedOffer, PriceQuote, PublicationStatus
from patobarato.sources.aliexpress_deal_check import AliExpressDealChecker
from patobarato.storage.repository import InMemoryRepository
from patobarato.stores.base import BaseStore
from patobarato.stores.registry import StoreRegistry

NOW = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)


class FakeAli(BaseStore):
    id = "aliexpress"
    name = "AliExpress"

    def __init__(self, prices):
        self.prices = prices
        self.calls: list[str] = []

    def canonical_url(self, product_id, country):
        return f"https://es.aliexpress.com/item/{product_id}.html"

    async def fetch_price(self, product_id, canonical_url):
        self.calls.append(product_id)
        value = self.prices.get(product_id)
        if isinstance(value, Exception):
            raise value
        return PriceQuote(Decimal(value), None) if value is not None else None


def _source(**config):
    # An early «since» by default: these tests are about everything else.
    config = {"since": "2026-01-01", **config}
    return ApiSource(1, "aliexpress_deal_check", "aliexpress", "ES", config, 180, [], None)


async def _deal(repo, product, price="20.00", *, before_coupon=True, store="aliexpress", age_hours=30,
                status=PublicationStatus.ACTIVE, checked_at=None):
    offer = ParsedOffer(
        asin=product, country="ES", store=store, title=f"Producto {product}", price=Decimal(price),
        previous_price=None, coupon=None, hashtags=[], canonical_url=f"https://x/{product}", product_url=f"https://x/{product}",
    )
    source = repo.add_source(f"@c{product}")
    product_id = await repo.upsert_product(offer)
    offer_id = await repo.insert_offer(product_id, source.id, 1, offer, "raw", NOW)
    pid = await repo.insert_publication(
        offer_id, product_id, "ES", -1001, 5, Decimal(price), "https://aff", NOW - timedelta(hours=age_hours),
        price_before_coupon=before_coupon, status=status,
    )
    if checked_at is not None:
        await repo.mark_checked(pid, checked_at)
    return pid


def _pub(repo, pid):
    return next(p for p in repo.publications() if p["id"] == pid)


def _checker(repo, store, sleeps=None):
    async def sleep(seconds):
        if sleeps is not None:
            sleeps.append(seconds)

    return AliExpressDealChecker(StoreRegistry([store]), repo, lambda: NOW, sleep, delay_seconds=0.5)


async def test_ends_a_deal_whose_price_went_up_and_keeps_the_others(caplog):
    repo = InMemoryRepository()
    up = await _deal(repo, "1001", "20.00")
    same = await _deal(repo, "1002", "20.00")
    cheaper = await _deal(repo, "1003", "20.00")
    store, sleeps = FakeAli({"1001": "24.99", "1002": "20.00", "1003": "17.50"}), []
    with caplog.at_level(logging.INFO):
        await _checker(repo, store, sleeps).run(_source())
    assert _pub(repo, up)["status"] == PublicationStatus.ENDED
    assert _pub(repo, up)["ended_at"] == NOW and _pub(repo, up)["post_synced_at"] is None
    for pid in (same, cheaper):
        assert _pub(repo, pid)["status"] == PublicationStatus.ACTIVE
        assert _pub(repo, pid)["checked_at"] == NOW
    assert sleeps == [0.5, 0.5]
    assert "AliExpressDealCheck: 3 revisados, 1 terminados, 2 siguen, 0 sin precio, 0 fallidos" in caplog.text


async def test_a_few_cents_of_difference_do_not_end_a_deal():
    repo = InMemoryRepository()
    within = await _deal(repo, "1001", "20.00")
    beyond = await _deal(repo, "1002", "20.00")
    await _checker(repo, FakeAli({"1001": "20.40", "1002": "20.41"})).run(_source())
    assert _pub(repo, within)["status"] == PublicationStatus.ACTIVE
    assert _pub(repo, beyond)["status"] == PublicationStatus.ENDED
    # The margin comes from the source's config.
    other = InMemoryRepository()
    strict = await _deal(other, "1001", "20.00")
    await _checker(other, FakeAli({"1001": "20.01"})).run(_source(tolerance_pct=0))
    assert _pub(other, strict)["status"] == PublicationStatus.ENDED


async def test_only_checks_deals_whose_published_price_came_from_the_api():
    repo = InMemoryRepository()
    # A price taken from a channel's message may include a coupon or coins: it is not comparable.
    from_message = await _deal(repo, "1001", before_coupon=False)
    amazon = await _deal(repo, "B000000001", store="amazon")
    ended = await _deal(repo, "1002", status=PublicationStatus.ENDED)
    recent = await _deal(repo, "1003", checked_at=NOW - timedelta(hours=2))
    old = await _deal(repo, "1004", age_hours=24 * 40)
    store = FakeAli({})
    await _checker(repo, store).run(_source())
    assert store.calls == []
    for pid in (from_message, amazon, recent, old):
        assert _pub(repo, pid)["status"] == PublicationStatus.ACTIVE
    assert _pub(repo, ended)["status"] == PublicationStatus.ENDED


async def test_a_product_without_price_or_a_failed_request_is_left_active():
    repo = InMemoryRepository()
    no_price = await _deal(repo, "1001")
    failed = await _deal(repo, "1002")
    await _checker(repo, FakeAli({"1001": None, "1002": RuntimeError("boom")})).run(_source())
    assert _pub(repo, no_price)["status"] == PublicationStatus.ACTIVE
    assert _pub(repo, no_price)["checked_at"] == NOW
    # A failed request is not «checked»: the next pass tries again.
    assert _pub(repo, failed)["status"] == PublicationStatus.ACTIVE
    assert _pub(repo, failed)["checked_at"] is None


async def test_respects_the_batch_and_does_nothing_without_the_store():
    repo = InMemoryRepository()
    for i in range(5):
        await _deal(repo, f"100{i}")
    store = FakeAli({f"100{i}": "20.00" for i in range(5)})
    await _checker(repo, store).run(_source(batch=2))
    assert len(store.calls) == 2
    await AliExpressDealChecker(StoreRegistry([]), repo, lambda: NOW).run(_source())


async def test_only_deals_published_after_the_given_date_are_checked():
    repo = InMemoryRepository()
    before = await _deal(repo, "1001", age_hours=48)
    after = await _deal(repo, "1002", age_hours=5)
    store = FakeAli({"1001": "99.00", "1002": "99.00"})
    since = (NOW - timedelta(hours=24)).isoformat()
    await _checker(repo, store).run(_source(since=since))
    assert store.calls == ["1002"]
    assert _pub(repo, before)["status"] == PublicationStatus.ACTIVE
    assert _pub(repo, after)["status"] == PublicationStatus.ENDED


async def test_by_default_deals_from_before_the_price_change_are_left_alone():
    from patobarato.sources.aliexpress_deal_check import DEFAULT_SINCE

    repo = InMemoryRepository()
    assert DEFAULT_SINCE == datetime(2026, 12, 10, tzinfo=UTC)
    # NOW is 9 Dec: everything is older than the default date.
    await _deal(repo, "1001", age_hours=5)
    store = FakeAli({"1001": "99.00"})
    await _checker(repo, store).run(ApiSource(1, "aliexpress_deal_check", "aliexpress", "ES", {}, 180, [], None))
    assert store.calls == []
