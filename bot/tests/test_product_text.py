import pytest

from patobarato.enrich.product_text import CATEGORIES, build_prompt, parse_answer

GOOD = (
    "Una aspiradora sin cable ligera y fácil de manejar, pensada para repasar la casa a diario sin "
    "enchufes de por medio. Su depósito se vacía en un gesto."
)


def test_prompt_asks_for_json_with_an_example_and_the_title():
    prompt = build_prompt("Cecotec Conga 1500")
    assert "json" in prompt
    assert '"category"' in prompt and '"description"' in prompt
    assert prompt.rstrip().endswith("Título del producto: Cecotec Conga 1500")
    for key in CATEGORIES:
        assert key in prompt


def test_valid_answer_is_trimmed_and_kept():
    text = parse_answer({"description": "  " + GOOD.replace(" ", "  ", 1), "category": " Hogar "})
    assert text is not None
    assert text.description == GOOD
    assert text.category == "hogar"


def test_short_title_is_kept_trimmed_or_dropped():
    text = parse_answer({"description": GOOD, "category": "hogar", "short_title": "  Cecotec Conga 1500 robot aspirador. "})
    assert text.short_title == "Cecotec Conga 1500 robot aspirador"
    assert parse_answer({"description": GOOD, "short_title": "Amazon Echo Dot 5.ª generación"}).short_title == (
        "Amazon Echo Dot 5.ª generación"
    )
    for bad in (None, 3, "Tv", "x" * 71, "Oferta Cecotec Conga", "Conga 1500 al mejor precio", "Conga -30%"):
        text = parse_answer({"description": GOOD, "category": "hogar", "short_title": bad})
        assert text is not None and text.short_title is None


def test_prompt_asks_for_a_short_title():
    prompt = build_prompt("Cecotec Conga 1500")
    assert '"short_title"' in prompt and "short_title:" in prompt


def test_unknown_category_becomes_otros():
    assert parse_answer({"description": GOOD, "category": "jardín"}).category == "otros"
    assert parse_answer({"description": GOOD}).category == "otros"


@pytest.mark.parametrize(
    "bad",
    [
        GOOD + " Ahora por solo 19,99 €.",
        GOOD + " Con un 30 % de descuento.",
        GOOD + " Es la mejor del mercado.",
        GOOD + " Un imprescindible en casa.",
        GOOD + " Lo hemos probado y nos encanta.",
        GOOD + " Una oferta que no puedes dejar pasar.",
        GOOD + " Disponible en Amazon.",
        "Muy buena.",
        "x" * 500,
    ],
)
def test_answers_breaking_a_rule_are_rejected(bad):
    assert parse_answer({"description": bad, "category": "hogar"}) is None


def test_missing_or_non_text_description_is_rejected():
    assert parse_answer({"category": "hogar"}) is None
    assert parse_answer({"description": 12, "category": "hogar"}) is None


def test_draft_prompt_asks_for_a_post_title():
    from patobarato.enrich.product_text import build_draft_prompt

    prompt = build_draft_prompt("COSORI Freidora 5,5L")
    assert "title, tagline, short_title, description y category" in prompt
    assert prompt.endswith("Título del producto: COSORI Freidora 5,5L")


def test_parse_draft_answer_validates_the_title():
    from patobarato.enrich.product_text import parse_draft_answer

    description = (
        "Una freidora de aire de gran capacidad para cocinar con muy poco aceite, pensada para familias. "
        "Sus programas automáticos ponen las cosas fáciles en el día a día."
    )
    ok = parse_draft_answer({"title": "Cosori freidora de aire de 5,5 L.", "description": description, "category": "hogar"})
    assert ok is not None and ok.title == "Cosori freidora de aire de 5,5 L"
    assert parse_draft_answer({"title": "Corto", "description": description}).title is None
    assert parse_draft_answer({"title": "La mejor freidora de aire del mercado", "description": description}).title is None
    assert parse_draft_answer({"title": "Cosori freidora de aire de 5,5 L", "description": "corta"}) is None


def test_a_percentage_that_is_a_feature_is_fine_but_a_discount_is_not():
    from patobarato.enrich.product_text import parse_answer, why_rejected

    spec = (
        "Un monitor de 27 pulgadas con panel IPS de 200 Hz que cubre el 95 % de la gama DCI-P3, "
        "pensado para jugar con imagen fluida y colores fieles."
    )
    assert parse_answer({"description": spec, "category": "tecnologia"}) is not None
    assert why_rejected({"description": spec, "category": "tecnologia"}) is None
    for bad in (spec + " Ahora con un -30 % en la tienda.", spec + " Lleva un 30% de dto."):
        assert parse_answer({"description": bad, "category": "tecnologia"}) is None
        assert why_rejected({"description": bad, "category": "tecnologia"}).startswith("texto no permitido")
    assert why_rejected({"category": "hogar"}) == "sin descripción"
    assert why_rejected({"description": "Corta."}).startswith("longitud")
