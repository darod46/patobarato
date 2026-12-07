import logging
from datetime import UTC, datetime
from decimal import Decimal

import pytest

from patobarato.models import AmazonApiReading, ApiSource
from patobarato.sources.amazon_api_refresh import AmazonApiRefresher
from patobarato.storage.repository import InMemoryRepository
from patobarato.stores.amazon_creators import CreatorsApiError, CreatorsItem, CreatorsThrottled

NOW = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)


def _source() -> ApiSource:
    return ApiSource(
        id=1, type="amazon_api", identifier="creators", country="ES", config={}, every_minutes=240,
        hashtags=[], last_run_at=None,
    )


def _item(asin: str, price: str | None = "10.00") -> CreatorsItem:
    return CreatorsItem(
        asin=asin,
        price=Decimal(price) if price else None,
        previous_price=None,
        image_url=f"https://m.media-amazon.com/images/I/{asin}.jpg",
        availability="IN_STOCK",
        title=None,
    )


class _Api:
    def __init__(self, unknown: set[str] | None = None, failures: list[Exception] | None = None) -> None:
        self.calls: list[list[str]] = []
        self._unknown = unknown or set()
        self._failures = failures or []

    async def get_items(self, asins: list[str]) -> dict[str, CreatorsItem]:
        self.calls.append(list(asins))
        if self._failures:
            raise self._failures.pop(0)
        return {a: _item(a) for a in asins if a not in self._unknown}


def _refresher(api, repo, sleeps=None):
    async def sleep(seconds: float) -> None:
        if sleeps is not None:
            sleeps.append(seconds)

    return AmazonApiRefresher(api, repo, lambda: NOW, sleep, delay_seconds=1.1)


async def test_reads_every_asin_in_batches_of_ten_pausing_between_requests():
    repo = InMemoryRepository()
    repo.amazon_api_asins = [f"B0AAAAAA{i:02d}" for i in range(23)]
    api, sleeps = _Api(), []
    await _refresher(api, repo, sleeps).run(_source())
    assert [len(c) for c in api.calls] == [10, 10, 3]
    assert sleeps == [1.1, 1.1]  # one request per second is the API's starting limit
    assert len(repo.amazon_api_readings) == 23
    assert repo.amazon_api_readings[("B0AAAAAA00", "ES")] == AmazonApiReading(
        asin="B0AAAAAA00",
        country="ES",
        price=Decimal("10.00"),
        previous_price=None,
        image_url="https://m.media-amazon.com/images/I/B0AAAAAA00.jpg",
        availability="IN_STOCK",
        checked_at=NOW,
    )


async def test_an_asin_the_api_does_not_serve_is_stored_without_price_or_image():
    repo = InMemoryRepository()
    repo.amazon_api_asins = ["B0AAAAAAA1", "B0AAAAAAA2"]
    # An earlier reading must not stay visible on the web once the API stops serving the product.
    await repo.save_amazon_api_readings(
        [AmazonApiReading("B0AAAAAAA2", "ES", Decimal("5"), None, "https://m.media-amazon.com/x.jpg", "IN_STOCK", NOW)]
    )
    await _refresher(_Api(unknown={"B0AAAAAAA2"}), repo).run(_source())
    assert repo.amazon_api_readings[("B0AAAAAAA2", "ES")] == AmazonApiReading(
        asin="B0AAAAAAA2", country="ES", price=None, previous_price=None, image_url=None,
        availability=None, checked_at=NOW,
    )


async def test_throttled_request_waits_what_the_api_asks_and_is_retried_once():
    repo = InMemoryRepository()
    repo.amazon_api_asins = ["B0AAAAAAA1"]
    api, sleeps = _Api(failures=[CreatorsThrottled(30)]), []
    await _refresher(api, repo, sleeps).run(_source())
    assert sleeps == [30]
    assert len(api.calls) == 2
    assert ("B0AAAAAAA1", "ES") in repo.amazon_api_readings


async def test_throttled_twice_stops_the_run_keeping_what_was_read():
    repo = InMemoryRepository()
    repo.amazon_api_asins = [f"B0AAAAAA{i:02d}" for i in range(15)]

    class _Second(_Api):
        async def get_items(self, asins):
            if len(self.calls) >= 1:
                self.calls.append(list(asins))
                raise CreatorsThrottled(None)
            return await super().get_items(asins)

    api = _Second()
    with pytest.raises(CreatorsThrottled):
        await _refresher(api, repo).run(_source())
    assert len(repo.amazon_api_readings) == 10


async def test_an_api_error_stops_the_run_and_reaches_the_scheduler():
    repo = InMemoryRepository()
    repo.amazon_api_asins = ["B0AAAAAAA1"]
    with pytest.raises(CreatorsApiError):
        await _refresher(_Api(failures=[CreatorsApiError("getItems failed: HTTP 403 (AssociateNotEligible)")]), repo).run(
            _source()
        )
    assert repo.amazon_api_readings == {}


async def test_logs_a_summary_without_asins(caplog):
    repo = InMemoryRepository()
    repo.amazon_api_asins = ["B0AAAAAAA1", "B0AAAAAAA2"]
    with caplog.at_level(logging.INFO):
        await _refresher(_Api(unknown={"B0AAAAAAA2"}), repo).run(_source())
    assert "AmazonApi: 2 products, 1 with price, 1 not served" in caplog.text


async def test_nothing_to_read_makes_no_request():
    api = _Api()
    await _refresher(api, InMemoryRepository()).run(_source())
    assert api.calls == []
