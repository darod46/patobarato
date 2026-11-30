from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from patobarato.models import ApiSource
from patobarato.sources.guide_aliexpress import (
    GuideAliExpressMatcher,
    accepts,
    key_tokens,
)
from patobarato.storage.repository import InMemoryRepository
from patobarato.stores.aliexpress_client import AliProduct

NOW = datetime(2026, 12, 1, 10, tzinfo=UTC)


def product(pid: str, title: str, shop: str) -> AliProduct:
    return AliProduct(pid, title, Decimal("19.99"), None, None, None, f"https://x/{pid}", None, None, shop)


def test_key_tokens():
    assert key_tokens("Anker Zolo 20.000 mAh 45 W (2 cables)") == ("anker", ["20000", "45"])
    assert key_tokens("Sony WH-CH520") == ("sony", ["whch520"])
    assert key_tokens("Catit Pixi 2,5 L") == ("catit", ["25"])
    assert key_tokens("Catit Pixi") == ("catit", ["pixi"])
    assert key_tokens("Sony DualSense (PS5)") == ("sony", ["dualsense"])
    assert key_tokens("Kindle") is None


def test_accepts_only_the_official_store_with_brand_and_model():
    name = "Soundcore Life Q30"
    assert accepts(name, product("1", "Soundcore Life Q30 Hybrid ANC Headphones", "Soundcore Official Store"))
    # Look-alike: right title, unofficial seller.
    assert not accepts(name, product("2", "Soundcore Life Q30 Headphones", "Best Audio Shop"))
    # Official store, different model.
    assert not accepts(name, product("3", "Soundcore Life Q20 Headphones", "Soundcore Official Store"))
    # No shop name from the API: never accepted.
    assert not accepts(name, product("4", "Soundcore Life Q30", ""))


class FakeClient:
    def __init__(self, results):
        self.results = results
        self.queries = []

    async def product_query(self, keywords, category_ids, page_size, page_no, sort="LAST_VOLUME_DESC"):
        self.queries.append(keywords)
        return self.results.get(keywords, [])


async def _no_sleep(_):
    return None


@pytest.mark.asyncio
async def test_runner_adds_the_match_and_marks_every_item_searched():
    repo = InMemoryRepository()
    repo.add_guide_item(1, "UGREEN Nexode 20.000 mAh 45 W", ["amazon"])
    repo.add_guide_item(2, "Mario Kart World", ["amazon"])
    repo.add_guide_item(3, "Ya tiene AliExpress 123", ["amazon", "aliexpress"])
    repo.add_guide_item(4, "Michelin CrossClimate 2 205", ["neumaticos"])
    client = FakeClient({
        "UGREEN Nexode 20.000 mAh 45 W": [
            product("9", "Power Bank 20000mAh 45W", "Cheap Store"),
            product("10", "UGREEN Nexode Power Bank 20000mAh 45W", "UGREEN Official Store"),
        ],
    })
    runner = GuideAliExpressMatcher(client, repo, lambda pid: f"https://es.aliexpress.com/item/{pid}.html", lambda: NOW, _no_sleep)
    await runner.run(ApiSource(id=1, type="guide_aliexpress", identifier="guides", country="ES", config={}, every_minutes=180, hashtags=[], last_run_at=None))
    assert client.queries == ["UGREEN Nexode 20.000 mAh 45 W", "Mario Kart World"]
    assert repo.guide_items[1]["stores"][-1] == ("aliexpress", "10", "https://es.aliexpress.com/item/10.html", "Tienda oficial")
    assert [s for s, *_ in repo.guide_items[2]["stores"]] == ["amazon"]
    assert repo.guide_items[1]["ali_checked_at"] == NOW and repo.guide_items[2]["ali_checked_at"] == NOW
    # Searched items wait recheck_days before the next search.
    assert await repo.list_guide_items_to_match("aliexpress", NOW - timedelta(days=14), 20) == []
