import logging
from datetime import UTC, datetime

from patobarato.enrich.deepseek import DeepSeekError, DeepSeekFatal
from patobarato.enrich.product_facets import (
    ProductFacets,
    build_facets_prompt,
    build_tagline_prompt,
    parse_facets,
    parse_tagline,
)
from patobarato.enrich.tagline import TaglineWriter
from patobarato.models import ApiSource, ProductForFacets
from patobarato.sources.product_facets import ProductFacetsRunner
from patobarato.storage.repository import InMemoryRepository

NOW = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
TITLE = "COSORI Freidora de Aire 5,5 L CP158-AF, 11 programas, cesta antiadherente"
DESCRIPTION = "Una freidora de aire de 5,5 litros pensada para cocinar para tres o cuatro personas."

GOOD = {
    "brand": "Cosori",
    "product_type": "Freidora de aire",
    "model": "CP158-AF",
    "for_whom": ["Hogares de tres o cuatro personas que cocinan a diario.", "Quien quiere freír con muy poco aceite"],
    "not_for": ["Familias grandes: 5,5 litros se quedan cortos para más de cuatro raciones"],
    "check": ["Que te cabe en la encimera: mira las medidas en la ficha de la tienda", "Si la cesta es apta para lavavajillas"],
}


def test_prompt_carries_the_title_and_the_description():
    prompt = build_facets_prompt(TITLE, DESCRIPTION)
    assert TITLE in prompt and DESCRIPTION in prompt
    assert "product_type" in prompt and "for_whom" in prompt and "check" in prompt


def test_parse_normalizes_type_and_keeps_brand_and_model_found_in_the_title():
    facets = parse_facets(GOOD, TITLE)
    assert facets == ProductFacets(
        brand="Cosori",
        product_type="freidora de aire",
        model="CP158-AF",
        for_whom=["Hogares de tres o cuatro personas que cocinan a diario", "Quien quiere freír con muy poco aceite"],
        not_for=["Familias grandes: 5,5 litros se quedan cortos para más de cuatro raciones"],
        check=["Que te cabe en la encimera: mira las medidas en la ficha de la tienda", "Si la cesta es apta para lavavajillas"],
    )


def test_brand_and_model_that_are_not_in_the_title_are_dropped():
    facets = parse_facets({**GOOD, "brand": "Philips", "model": "XL-9000"}, TITLE)
    assert facets is not None and facets.brand is None and facets.model is None
    # A «model» that only repeats the brand or the product type says nothing.
    assert parse_facets({**GOOD, "model": "Cosori"}, TITLE).model is None


def test_bullets_with_prices_superlatives_or_test_claims_are_dropped():
    facets = parse_facets(
        {
            **GOOD,
            "for_whom": ["Quien busca el mejor precio del mercado", "Hogares de tres o cuatro personas"],
            "not_for": ["Lo hemos probado y no sirve para familias grandes"],
            "check": ["Si está en oferta con descuento del 20%", "Si la cesta es apta para lavavajillas"],
        },
        TITLE,
    )
    assert facets.for_whom == ["Hogares de tres o cuatro personas"]
    assert facets.not_for == []
    assert facets.check == ["Si la cesta es apta para lavavajillas"]


def test_answer_without_a_usable_type_or_without_bullets_is_rejected():
    assert parse_facets({**GOOD, "product_type": ""}, TITLE) is None
    assert parse_facets({**GOOD, "product_type": "la mejor freidora de aire del mercado para tu cocina"}, TITLE) is None
    assert parse_facets({**GOOD, "for_whom": []}, TITLE) is None
    assert parse_facets({**GOOD, "check": "no es una lista"}, TITLE) is None
    assert parse_facets({}, TITLE) is None


def test_lists_are_capped_and_too_short_or_too_long_bullets_dropped():
    facets = parse_facets(
        {**GOOD, "for_whom": ["Sí", "a" * 200, *[f"Quien cocina a diario para {n} personas" for n in range(2, 8)]]},
        TITLE,
    )
    assert len(facets.for_whom) == 3


def test_tagline_is_one_clean_line_without_sales_talk():
    assert "tagline" in build_tagline_prompt(TITLE)
    assert parse_tagline({"tagline": " Para cocinar para tres o cuatro con muy poco aceite. "}) == (
        "Para cocinar para tres o cuatro con muy poco aceite"
    )
    assert parse_tagline({"tagline": "¡El mejor precio del año!"}) is None
    assert parse_tagline({"tagline": "Corto"}) is None
    assert parse_tagline({"tagline": "x" * 120}) is None
    assert parse_tagline({"tagline": "Para freír con poco aceite 🔥 todos los días"}) is None
    assert parse_tagline({"tagline": "Primera línea de texto\nsegunda línea de texto"}) is None
    assert parse_tagline({}) is None


class _Client:
    def __init__(self, answers):
        self._answers = list(answers)
        self.prompts: list[str] = []

    async def json_completion(self, system, user, *, max_tokens=400):
        self.prompts.append(user)
        answer = self._answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer


def _source():
    return ApiSource(id=1, type="product_facets", identifier="deepseek", country="ES", config={"batch": 5},
                     every_minutes=10, hashtags=[], last_run_at=None)


async def test_runner_saves_the_facets_and_counts_a_bad_answer_as_an_attempt(caplog):
    repo = InMemoryRepository()
    repo.facets_queue = [ProductForFacets(1, TITLE, DESCRIPTION, 0), ProductForFacets(2, TITLE, DESCRIPTION, 1)]
    client = _Client([GOOD, {"product_type": ""}])
    with caplog.at_level(logging.INFO):
        await ProductFacetsRunner(client, repo, lambda: NOW).run(_source())
    assert repo.product_facets[1]["facets"].product_type == "freidora de aire"
    assert repo.product_facets[1]["at"] == NOW
    assert 2 not in repo.product_facets
    assert repo.facets_attempts == {2: 2}
    assert "ProductFacets: 1 productos, 1 fallidos" in caplog.text


async def test_runner_stops_when_deepseek_is_unavailable_and_survives_one_failed_call():
    repo = InMemoryRepository()
    repo.facets_queue = [ProductForFacets(i, TITLE, DESCRIPTION, 0) for i in (1, 2, 3)]
    client = _Client([DeepSeekError("HTTP 500"), DeepSeekFatal("HTTP 402"), GOOD])
    await ProductFacetsRunner(client, repo, lambda: NOW).run(_source())
    assert repo.facets_attempts == {1: 1}
    assert repo.product_facets == {}
    assert len(client.prompts) == 2


FULL = {
    **GOOD,
    "description": "Una freidora de aire de 5,5 litros pensada para cocinar para tres o cuatro personas con muy poco aceite cada día.",
    "category": "hogar",
    "short_title": "Cosori freidora de aire 5,5 L",
    "tagline": "Para cocinar para tres o cuatro con muy poco aceite",
}


async def test_writer_makes_no_call_for_a_product_that_already_has_its_line():
    repo = InMemoryRepository()
    repo.product_taglines[7] = "Para cocinar con muy poco aceite cada día"
    client = _Client([])
    assert await TaglineWriter(client, repo, lambda: NOW).tagline_for(7, TITLE) == "Para cocinar con muy poco aceite cada día"
    assert client.prompts == []


async def test_writer_does_everything_in_one_call_for_a_new_product():
    repo = InMemoryRepository()
    client = _Client([FULL])
    assert await TaglineWriter(client, repo, lambda: NOW).tagline_for(8, TITLE) == FULL["tagline"]
    assert len(client.prompts) == 1
    assert repo.product_texts[8]["description"] == FULL["description"]
    assert repo.product_texts[8]["at"] == NOW
    assert repo.product_facets[8]["facets"].product_type == "freidora de aire"
    assert repo.product_taglines[8] == FULL["tagline"]
    # Nothing is left for the runners: the next post of this product costs no call either.
    assert await TaglineWriter(_Client([]), repo, lambda: NOW).tagline_for(8, TITLE) == FULL["tagline"]


async def test_writer_asks_only_for_what_an_already_described_product_lacks():
    repo = InMemoryRepository()
    repo.product_texts[9] = {"description": DESCRIPTION, "category": "hogar", "short_title": None, "at": NOW}
    client = _Client([{**GOOD, "tagline": FULL["tagline"]}])
    assert await TaglineWriter(client, repo, lambda: NOW).tagline_for(9, TITLE) == FULL["tagline"]
    assert DESCRIPTION in client.prompts[0] and "description y category" not in client.prompts[0]
    assert repo.product_texts[9]["description"] == DESCRIPTION
    assert repo.product_facets[9]["facets"].brand == "Cosori"
    # With description and facets already there, only the line is asked for.
    repo.product_texts[10] = repo.product_texts[9]
    repo.product_facets[10] = repo.product_facets[9]
    client = _Client([{"tagline": FULL["tagline"]}])
    assert await TaglineWriter(client, repo, lambda: NOW).tagline_for(10, TITLE) == FULL["tagline"]
    assert "product_type" not in client.prompts[0]


async def test_facets_runner_also_stores_the_line_when_the_product_has_none():
    repo = InMemoryRepository()
    repo.facets_queue = [ProductForFacets(1, TITLE, DESCRIPTION, 0)]
    client = _Client([{**GOOD, "tagline": FULL["tagline"]}])
    await ProductFacetsRunner(client, repo, lambda: NOW).run(_source())
    assert "tagline" in client.prompts[0]
    assert repo.product_taglines[1] == FULL["tagline"]


async def test_tagline_writer_never_raises_nor_delays_the_post():
    import asyncio

    repo = InMemoryRepository()
    assert await TaglineWriter(_Client([DeepSeekError("HTTP 500")]), repo, lambda: NOW).tagline_for(1, TITLE) is None
    assert await TaglineWriter(_Client([{"tagline": "¡Oferta!"}]), repo, lambda: NOW).tagline_for(1, TITLE) is None
    assert await TaglineWriter(_Client([]), repo, lambda: NOW).tagline_for(1, "  ") is None

    class _Slow:
        async def json_completion(self, system, user, *, max_tokens=400):
            await asyncio.sleep(5)
            return FULL

    assert await TaglineWriter(_Slow(), repo, lambda: NOW, timeout_seconds=0.01).tagline_for(1, TITLE) is None
    assert repo.product_taglines == {} and repo.product_texts == {}

    class _BrokenRepo(InMemoryRepository):
        async def product_enrich_state(self, product_id):
            raise RuntimeError("db down")

    assert await TaglineWriter(_Client([]), _BrokenRepo(), lambda: NOW).tagline_for(1, TITLE) is None


async def test_runner_only_takes_products_with_a_deal_since_the_feature_went_live():
    from patobarato.sources.product_facets import DEFAULT_SINCE

    repo = InMemoryRepository()
    await ProductFacetsRunner(_Client([]), repo, lambda: NOW).run(_source())
    assert repo.facets_since == DEFAULT_SINCE == datetime(2026, 12, 7, tzinfo=UTC)
    for raw, expected in [("2026-11-01", datetime(2026, 11, 1, tzinfo=UTC)), ("no es fecha", DEFAULT_SINCE)]:
        source = ApiSource(id=1, type="product_facets", identifier="deepseek", country="ES",
                           config={"since": raw}, every_minutes=10, hashtags=[], last_run_at=None)
        await ProductFacetsRunner(_Client([]), repo, lambda: NOW).run(source)
        assert repo.facets_since == expected
