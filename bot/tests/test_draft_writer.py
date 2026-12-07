from datetime import UTC, datetime
from decimal import Decimal

import pytest

from patobarato.enrich.deepseek import DeepSeekError
from patobarato.enrich.draft_writer import DraftTextError, DraftWriter
from patobarato.models import ParsedOffer, PublicationStatus
from patobarato.storage.repository import InMemoryRepository

NOW = datetime(2026, 12, 1, 12, 0, tzinfo=UTC)
DESCRIPTION = (
    "Una freidora de aire de gran capacidad para cocinar con muy poco aceite, pensada para familias. "
    "Sus programas automáticos ponen las cosas fáciles en el día a día."
)
GOOD = {
    "title": "Cosori freidora de aire de 5,5 L con 11 programas",
    "short_title": "Cosori freidora de aire 5,5 L",
    "description": DESCRIPTION,
    "category": "hogar",
}


class _FakeClient:
    def __init__(self, answers):
        self._answers = list(answers)
        self.prompts = []

    async def json_completion(self, system, user, **_):
        self.prompts.append(user)
        answer = self._answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer


async def _draft(repo, title="COSORI Freidora Aire 5,5L 1700W 11 Programas Cesta Antiadherente Sin Aceite"):
    offer = ParsedOffer(
        asin="A1", country="ES", store="amazon", title=title, price=Decimal("1"),
        previous_price=None, coupon=None, hashtags=[], canonical_url="https://a/A1", product_url="https://a/A1",
    )
    product_id = await repo.upsert_product(offer)
    await repo.insert_publication(
        offer_id=0, product_id=product_id, country="ES", channel="web", chat_id=None,
        message_id=None, published_price=Decimal("1"), affiliate_url="u", published_at=NOW,
        status=PublicationStatus.DRAFT,
    )
    return product_id, repo.publications()[-1]["id"]


async def test_writes_title_and_web_texts():
    repo = InMemoryRepository()
    product_id, pub = await _draft(repo)
    client = _FakeClient([GOOD])
    result = await DraftWriter(client, repo, lambda: NOW).write(pub)
    assert result == {"text": "deepseek"}
    assert "COSORI Freidora Aire" in client.prompts[0]
    assert repo.product_titles[product_id] == GOOD["title"]
    assert repo.product_texts[product_id] == {
        "description": DESCRIPTION, "category": "hogar", "short_title": GOOD["short_title"], "at": NOW,
    }


async def test_bad_title_keeps_store_title_but_saves_text():
    repo = InMemoryRepository()
    product_id, pub = await _draft(repo, title="Original largo de la tienda con muchas palabras")
    await DraftWriter(_FakeClient([{**GOOD, "title": "Chollo al mejor precio"}]), repo, lambda: NOW).write(pub)
    assert repo.product_titles[product_id] == "Original largo de la tienda con muchas palabras"
    assert product_id in repo.product_texts


async def test_retries_an_answer_that_breaks_the_rules_then_fails():
    repo = InMemoryRepository()
    _, pub = await _draft(repo)
    bad = {**GOOD, "description": "Precio increíble, 50 % de descuento."}
    client = _FakeClient([bad, GOOD])
    assert await DraftWriter(client, repo, lambda: NOW).write(pub) == {"text": "deepseek"}
    with pytest.raises(DraftTextError):
        await DraftWriter(_FakeClient([bad, bad]), repo, lambda: NOW).write(pub)


async def test_api_error_raises():
    repo = InMemoryRepository()
    _, pub = await _draft(repo)
    with pytest.raises(DraftTextError):
        await DraftWriter(_FakeClient([DeepSeekError("HTTP 503")]), repo, lambda: NOW).write(pub)


async def test_hand_edited_text_is_kept_unless_forced():
    repo = InMemoryRepository()
    product_id, pub = await _draft(repo)
    repo.manual_texts.add(product_id)
    client = _FakeClient([GOOD])
    assert await DraftWriter(client, repo, lambda: NOW).write(pub) == {"text": "manual"}
    assert client.prompts == []
    assert await DraftWriter(client, repo, lambda: NOW).write(pub, force=True) == {"text": "deepseek"}
    assert product_id not in repo.manual_texts
    assert repo.product_texts[product_id]["short_title"] == GOOD["short_title"]


async def test_missing_publication():
    with pytest.raises(LookupError):
        await DraftWriter(_FakeClient([]), InMemoryRepository(), lambda: NOW).write(999)


@pytest.mark.parametrize("title", ["", "Producto de Amazon"])
async def test_no_product_name_does_not_call_deepseek(title):
    from patobarato.enrich.draft_writer import MissingTitleError

    repo = InMemoryRepository()
    _, pub = await _draft(repo, title=title)
    client = _FakeClient([GOOD])
    with pytest.raises(MissingTitleError):
        await DraftWriter(client, repo, lambda: NOW).write(pub)
    assert client.prompts == []


async def test_an_answer_about_the_missing_title_is_rejected():
    repo = InMemoryRepository()
    _, pub = await _draft(repo)
    meta = {
        **GOOD,
        "short_title": "Producto sin título",
        "description": "No se ha proporcionado el título del producto, así que no es posible describir qué es, "
        "para qué sirve ni para quién está pensado sin inventar datos. Envíame el título para poder redactarla.",
    }
    with pytest.raises(DraftTextError):
        await DraftWriter(_FakeClient([meta, meta]), repo, lambda: NOW).write(pub)


async def test_stores_the_tagline_for_the_post_when_the_answer_brings_a_usable_one():
    repo = InMemoryRepository()
    product_id, pub = await _draft(repo)
    await DraftWriter(_FakeClient([{**GOOD, "tagline": "Para cocinar para tres o cuatro con muy poco aceite"}]), repo, lambda: NOW).write(pub)
    assert repo.product_taglines[product_id] == "Para cocinar para tres o cuatro con muy poco aceite"
    other = InMemoryRepository()
    product_id, pub = await _draft(other)
    client = _FakeClient([{**GOOD, "tagline": "¡El mejor precio!"}])
    assert await DraftWriter(client, other, lambda: NOW).write(pub) == {"text": "deepseek"}
    assert other.product_taglines == {}
    assert "tagline" in client.prompts[0]
