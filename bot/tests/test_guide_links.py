import logging
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from patobarato.models import ApiSource, GuideStoreLink
from patobarato.sources.guide_links import GuideLinkChecker, replacement
from patobarato.storage.repository import InMemoryRepository
from patobarato.stores.aliexpress_client import AliExpressError, AliProduct

NOW = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
NAME = "POCO X8 Pro"


def product(pid: str, title: str, price: str = "300.00", shop: str = "Tienda cualquiera") -> AliProduct:
    return AliProduct(pid, title, Decimal(price), None, None, None, f"https://x/{pid}", None, None, shop)


def test_replacement_prefers_the_official_store_and_never_the_dead_listing():
    candidates = [
        product("1", "POCO X8 Pro 5G 8+256 Global", shop="Otra tienda"),
        product("2", "POCO X8 Pro 5G 8+256 Global", shop="POCO Official Store"),
        product("9", "POCO X8 Pro 5G", shop="POCO Official Store"),
    ]
    assert replacement(NAME, candidates, Decimal("303.54"), dead_id="9").product_id == "2"


def test_replacement_from_another_seller_needs_a_similar_price():
    phone = product("1", "POCO X8 Pro 5G 8+256 Global Version", "289.00")
    case = product("2", "Funda para POCO X8 Pro silicona", "4.99")
    bundle = product("3", "POCO X8 Pro 5G 12+512 + auriculares", "620.00")
    other = product("4", "POCO X8 5G 8+256", "280.00")  # another model: «Pro» is missing
    last = Decimal("303.54")
    assert replacement(NAME, [case, bundle, other, phone], last, dead_id="9").product_id == "1"
    assert replacement(NAME, [case, bundle, other], last, dead_id="9") is None
    # Without a known price there is nothing to tell the phone from its case: official store only.
    assert replacement(NAME, [phone, case], None, dead_id="9") is None
    official = product("5", "POCO X8 Pro 5G", shop="POCO Official Store")
    assert replacement(NAME, [case, official], None, dead_id="9").product_id == "5"


def test_the_official_store_also_sells_accessories_so_its_price_is_checked_too():
    case = product("2", "POCO X8 Pro funda oficial", "9.99", shop="POCO Official Store")
    assert replacement(NAME, [case], Decimal("303.54"), dead_id="9") is None


def test_no_replacement_for_a_name_that_cannot_be_matched_safely():
    assert replacement("Kindle", [product("1", "Kindle 2026")], Decimal("100"), dead_id="9") is None


class FakeClient:
    def __init__(self, details=None, results=None):
        self.details = details or {}
        self.results = results or {}
        self.detail_calls: list[str] = []
        self.queries: list[str] = []

    async def product_detail(self, product_id):
        self.detail_calls.append(product_id)
        value = self.details.get(product_id)
        if isinstance(value, Exception):
            raise value
        return value

    async def product_query(self, keywords, category_ids, page_size, page_no, sort="LAST_VOLUME_DESC"):
        self.queries.append(keywords)
        return self.results.get(keywords, [])


def _source(**config):
    return ApiSource(1, "guide_links", "aliexpress", "ES", config, 240, [], None)


def _link(link_id=1, external_id="9", misses=0, last_price="303.54", name=NAME):
    return GuideStoreLink(link_id, 10 + link_id, name, external_id, misses, Decimal(last_price) if last_price else None)


def _checker(repo, client):
    async def sleep(_):
        return None

    return GuideLinkChecker(client, repo, lambda pid: f"https://es.aliexpress.com/item/{pid}.html", lambda: NOW, sleep)


async def test_a_listing_the_api_still_serves_is_left_as_it_is():
    repo = InMemoryRepository()
    repo.guide_links = [_link(misses=1)]
    client = FakeClient(details={"9": product("9", "POCO X8 Pro 5G")})
    await _checker(repo, client).run(_source())
    assert repo.guide_link_checks[1] == {"at": NOW, "misses": 0, "unavailable": False}
    assert client.queries == [] and repo.guide_relinks == {}


async def test_a_first_miss_is_only_counted():
    repo = InMemoryRepository()
    repo.guide_links = [_link(misses=0)]
    client = FakeClient()
    await _checker(repo, client).run(_source())
    # One empty answer may be a hiccup of the API: nothing changes on the web yet.
    assert repo.guide_link_checks[1] == {"at": NOW, "misses": 1, "unavailable": False}
    assert client.queries == []


async def test_a_listing_gone_twice_is_replaced_by_the_same_product_from_another_listing(caplog):
    repo = InMemoryRepository()
    repo.guide_links = [_link(misses=1)]
    client = FakeClient(results={NAME: [product("77", "POCO X8 Pro 5G 8+256 Global", "295.00")]})
    with caplog.at_level(logging.INFO):
        await _checker(repo, client).run(_source())
    assert repo.guide_relinks[1] == {
        "external_id": "77", "url": "https://es.aliexpress.com/item/77.html", "at": NOW,
    }
    assert "GuideLinks: 1 enlaces revisados, 0 siguen, 1 sustituidos, 0 retirados, 0 en espera, 0 fallidos" in caplog.text


async def test_a_listing_gone_twice_without_replacement_is_taken_off_the_guide():
    repo = InMemoryRepository()
    repo.guide_links = [_link(misses=1)]
    client = FakeClient(results={NAME: [product("2", "Funda POCO X8 Pro", "4.99")]})
    await _checker(repo, client).run(_source())
    assert repo.guide_link_checks[1] == {"at": NOW, "misses": 2, "unavailable": True}
    assert repo.guide_relinks == {}


async def test_a_listing_the_api_never_priced_is_never_touched():
    repo = InMemoryRepository()
    # Not every AliExpress listing is in the affiliate API: «not served» says nothing about this one.
    repo.guide_links = [_link(misses=5, last_price=None)]
    client = FakeClient()
    await _checker(repo, client).run(_source())
    assert repo.guide_link_checks[1]["unavailable"] is False
    assert client.queries == [] and repo.guide_relinks == {}


async def test_an_api_failure_changes_nothing_and_does_not_stop_the_batch():
    repo = InMemoryRepository()
    repo.guide_links = [_link(1, "9", misses=1), _link(2, "8", misses=1)]
    client = FakeClient(details={"9": AliExpressError("500", "boom"), "8": product("8", "POCO X8 Pro")})
    await _checker(repo, client).run(_source())
    assert 1 not in repo.guide_link_checks
    assert repo.guide_link_checks[2]["misses"] == 0


async def test_asks_for_the_links_not_checked_lately_up_to_the_batch():
    repo = InMemoryRepository()
    repo.guide_links = [_link(i, str(i)) for i in range(1, 6)]
    client = FakeClient()
    await _checker(repo, client).run(_source(batch=2, recheck_hours=12))
    assert client.detail_calls == ["1", "2"]
    assert repo.guide_links_asked == ("aliexpress", NOW - timedelta(hours=12), 2)


def test_another_model_of_the_family_is_not_a_replacement():
    last = Decimal("300")
    for name, title, same in [
        ("POCO X8 Pro", "POCO X8 Pro 5G 8+256 Global", True),
        ("POCO X8 Pro", "POCO X8 5G 8+256 Global", False),
        ("POCO X8 Pro", "POCO X8 Pro Max 5G", False),
        ("POCO X8 5G", "POCO X8 Pro 5G 8+256", False),
        ("Redmi Note 17 Pro Max 5G", "Xiaomi Redmi Note 17 Pro Max 5G Global", True),
        ("Redmi Note 17 Pro Max 5G", "Xiaomi Redmi Note 17 Pro 5G Global", False),
        ("Chuwi Ubox (Ryzen 5 6600H)", "CHUWI UBox Mini PC AMD Ryzen 5 6600H 16GB", True),
        ("Sony WH-CH520", "Sony WH-CH520 Wireless Headphones", True),
    ]:
        found = replacement(name, [product("1", title)], last, dead_id="9")
        assert (found is not None) is same, (name, title)
