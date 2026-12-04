import json
import logging

import httpx

from patobarato.publishing.indexnow import IndexNowNotifier

SITE = "https://www.patobarato.com"
KEY = "0123456789abcdef0123456789abcdef"


def _client(requests: list[httpx.Request], status: int = 200) -> httpx.AsyncClient:
    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(status)

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


async def test_posts_the_urls_with_host_key_and_key_location():
    requests: list[httpx.Request] = []
    notifier = IndexNowNotifier(_client(requests), KEY, SITE)
    await notifier.notify([f"{SITE}/guias/que-kindle-comprar"])
    [request] = requests
    assert request.method == "POST"
    assert str(request.url) == "https://api.indexnow.org/indexnow"
    assert json.loads(request.content) == {
        "host": "www.patobarato.com",
        "key": KEY,
        "keyLocation": f"{SITE}/{KEY}.txt",
        "urlList": [f"{SITE}/guias/que-kindle-comprar"],
    }


async def test_only_sends_urls_of_the_site_and_nothing_when_none_are_left():
    requests: list[httpx.Request] = []
    notifier = IndexNowNotifier(_client(requests), KEY, SITE)
    await notifier.notify(["https://www.amazon.es/dp/B0TEST", "https://patobarato.com/guias/x"])
    assert requests == []
    await notifier.notify([f"{SITE}/a", "https://otra.com/b", f"{SITE}/a"])
    assert json.loads(requests[0].content)["urlList"] == [f"{SITE}/a"]


async def test_without_key_does_nothing():
    requests: list[httpx.Request] = []
    await IndexNowNotifier(_client(requests), None, SITE).notify([f"{SITE}/a"])
    await IndexNowNotifier(_client(requests), "", SITE).notify([f"{SITE}/a"])
    assert requests == []


async def test_a_rejection_or_a_network_error_is_logged_never_raised(caplog):
    caplog.set_level(logging.WARNING)
    requests: list[httpx.Request] = []
    await IndexNowNotifier(_client(requests, status=422), KEY, SITE).notify([f"{SITE}/a"])

    def boom(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("down")

    await IndexNowNotifier(httpx.AsyncClient(transport=httpx.MockTransport(boom)), KEY, SITE).notify([f"{SITE}/b"])
    text = caplog.text
    assert "HTTP 422" in text and "ConnectError" in text
    assert KEY not in text


async def test_accepted_202_is_success(caplog):
    caplog.set_level(logging.WARNING)
    requests: list[httpx.Request] = []
    await IndexNowNotifier(_client(requests, status=202), KEY, SITE).notify([f"{SITE}/a"])
    assert caplog.text == ""
