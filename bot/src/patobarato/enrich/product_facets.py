"""Prompts and checks for what DeepSeek extracts from a product beyond its description.

* Facets: brand, type of product and model (structured data: similar products, future pages by type
  or brand) and three short lists for the deal page: who it suits, who it does not, and what to check
  before buying.
* Tagline: one line for the Telegram post saying what the product is for.

Same rules as the description (``product_text``): only what follows from the title, no prices, no
superlatives, no claims of having tested the product. Brand and model must appear in the title.
"""

import json
import re
import unicodedata
from dataclasses import dataclass

from patobarato.enrich.product_text import (
    FORBIDDEN,
    SHORT_FORBIDDEN,
    ProductText,
    build_prompt,
    parse_answer,
)
from patobarato.enrich.product_text import _EXAMPLE as _TEXT_EXAMPLE

TYPE_MAX_CHARS = 40
TYPE_MAX_WORDS = 4
NAME_MAX_CHARS = 40
BULLET_MIN_CHARS = 15
BULLET_MAX_CHARS = 140
MAX_FOR = 3
MAX_NOT_FOR = 2
MAX_CHECK = 3
TAGLINE_MIN_CHARS = 25
TAGLINE_MAX_CHARS = 90

_TYPE = re.compile(r"^[a-záéíóúñü0-9][a-záéíóúñü0-9 \-]*$")


@dataclass(frozen=True)
class ProductFacets:
    brand: str | None
    product_type: str
    model: str | None
    for_whom: list[str]
    not_for: list[str]
    check: list[str]


_EXAMPLE = {
    "brand": "Cosori",
    "product_type": "freidora de aire",
    "model": "CP158-AF",
    "for_whom": [
        "Hogares de tres o cuatro personas que cocinan a diario",
        "Quien quiere freír con muy poco aceite",
    ],
    "not_for": ["Familias grandes: 5,5 litros se quedan cortos para más de cuatro raciones"],
    "check": [
        "Que te cabe en la encimera: mira las medidas en la ficha de la tienda",
        "Si la cesta es apta para lavavajillas",
    ],
}
_TAGLINE_EXAMPLE = {"tagline": "Para cocinar para tres o cuatro con muy poco aceite"}


_FACET_RULES = [
    "- brand: la marca tal como aparece en el título, o null si el título no la dice.",
    "- product_type: qué tipo de producto es, en minúsculas y singular, de 1 a 4 palabras, "
    "genérico y sin marca ni modelo («freidora de aire», «auriculares inalámbricos», «taladro percutor»).",
    "- model: el modelo o referencia tal como aparece en el título, o null si no lo hay.",
    "- for_whom: 2 frases cortas sobre para quién o para qué uso encaja.",
    "- not_for: 1 frase corta sobre para quién no es la mejor opción, deducida de sus datos "
    "(capacidad, tamaño, tipo); lista vacía si no se puede deducir nada con seguridad.",
    "- check: 2 o 3 cosas que conviene comprobar en la tienda antes de comprar este tipo de producto "
    "(medidas, compatibilidad, qué incluye la caja, tipo de enchufe).",
    "- Cada frase de for_whom, not_for y check, de 20 a 120 caracteres, sin punto final, sin emojis.",
    "- tagline: una sola frase de 30 a 80 caracteres para acompañar al título en Telegram: para qué sirve "
    "o para quién es, sin repetir marca ni modelo y sin punto final.",
]

_COMMON_RULES = [
    "- Usa solo lo que se deduce del título y de la descripción. No inventes características.",
    "- No hables de precios, descuentos, ofertas ni de la tienda. Nada de superlativos "
    "(«el mejor», «imprescindible») ni digas que lo hemos probado.",
]


def build_facets_prompt(title: str, description: str | None) -> str:
    """Facets and tagline of a product that already has its description."""
    return "\n".join(
        [
            "Analiza este producto para su ficha en la web y devuelve datos estructurados.",
            *_FACET_RULES,
            *_COMMON_RULES,
            "",
            "Devuelve solo un objeto json con las claves brand, product_type, model, for_whom, not_for, "
            "check y tagline, como en este ejemplo:",
            json.dumps({**_EXAMPLE, **_TAGLINE_EXAMPLE}, ensure_ascii=False),
            "",
            f"Título del producto: {title}",
            f"Descripción: {description or '(sin descripción)'}",
        ]
    )


def build_full_prompt(title: str) -> str:
    """Everything DeepSeek writes about a new product, in one call: the description, short name and
    category of ``product_text.build_prompt`` plus the facets and the tagline."""
    head = build_prompt(title).partition("\nDevuelve solo")[0].rstrip("\n")
    example = {**_TEXT_EXAMPLE, **_EXAMPLE, **_TAGLINE_EXAMPLE}
    return "\n".join(
        [
            head,
            "",
            "Además, devuelve estos datos estructurados del producto:",
            *_FACET_RULES,
            "",
            "Devuelve solo un objeto json con las claves short_title, description, category, brand, "
            "product_type, model, for_whom, not_for, check y tagline, como en este ejemplo:",
            json.dumps(example, ensure_ascii=False),
            "",
            f"Título del producto: {title}",
        ]
    )


@dataclass(frozen=True)
class FullAnswer:
    """The usable parts of an answer; each one is None when it broke a rule."""

    text: ProductText | None
    facets: ProductFacets | None
    tagline: str | None


def parse_full(answer: dict, title: str) -> FullAnswer:
    return FullAnswer(parse_answer(answer), parse_facets(answer, title), parse_tagline(answer))


def _fold(text: str) -> str:
    """Lower case without accents, for «does the title say this?» checks."""
    plain = unicodedata.normalize("NFD", text.casefold())
    return "".join(c for c in plain if unicodedata.category(c) != "Mn")


def _name(value: object, title: str) -> str | None:
    """A brand or model, only when the title really carries it."""
    if not isinstance(value, str):
        return None
    name = " ".join(value.split())
    if not 2 <= len(name) <= NAME_MAX_CHARS or SHORT_FORBIDDEN.search(name):
        return None
    return name if _fold(name) in _fold(title) else None


def _product_type(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    kind = " ".join(value.split()).lower().rstrip(".")
    if not 3 <= len(kind) <= TYPE_MAX_CHARS or len(kind.split()) > TYPE_MAX_WORDS:
        return None
    if not _TYPE.match(kind) or SHORT_FORBIDDEN.search(kind) or FORBIDDEN.search(kind):
        return None
    return kind


def _bullets(value: object, limit: int) -> list[str] | None:
    """The usable sentences, or None when the value is not a list at all."""
    if not isinstance(value, list):
        return None
    out: list[str] = []
    for raw in value:
        if not isinstance(raw, str):
            continue
        text = " ".join(raw.split()).rstrip(".")
        if not BULLET_MIN_CHARS <= len(text) <= BULLET_MAX_CHARS or FORBIDDEN.search(text):
            continue
        if text not in out:
            out.append(text)
    return out[:limit]


def parse_facets(answer: dict, title: str) -> ProductFacets | None:
    """The validated facets, or None when the answer is unusable (the caller counts an attempt)."""
    kind = _product_type(answer.get("product_type"))
    for_whom = _bullets(answer.get("for_whom"), MAX_FOR)
    check = _bullets(answer.get("check"), MAX_CHECK)
    if kind is None or not for_whom or not check:
        return None
    brand = _name(answer.get("brand"), title)
    model = _name(answer.get("model"), title)
    if model is not None and _fold(model) in {_fold(brand or ""), _fold(kind)}:
        model = None
    return ProductFacets(
        brand=brand,
        product_type=kind,
        model=model,
        for_whom=for_whom,
        not_for=_bullets(answer.get("not_for"), MAX_NOT_FOR) or [],
        check=check,
    )


def build_tagline_prompt(title: str) -> str:
    return "\n".join(
        [
            "Escribe una sola frase para acompañar este producto en una publicación de Telegram.",
            "- De 30 a 80 caracteres: para qué sirve o para quién es, en lenguaje llano.",
            "- Usa solo lo que se deduce del título. No inventes características.",
            "- Sin precios, descuentos, ofertas ni el nombre de la tienda. Sin superlativos, sin decir "
            "que lo hemos probado, sin emojis, sin hashtags, sin comillas y sin punto final.",
            "- No repitas la marca ni el modelo: ya van en el título.",
            "",
            "Devuelve solo un objeto json con la clave tagline, como en este ejemplo:",
            json.dumps(_TAGLINE_EXAMPLE, ensure_ascii=False),
            "",
            f"Título del producto: {title}",
        ]
    )


def _has_symbols(text: str) -> bool:
    """Emoji and other pictographs (categories So/Sk/Cs and anything outside the BMP)."""
    return any(ord(c) > 0xFFFF or unicodedata.category(c) in ("So", "Sk", "Cs") for c in text)


def parse_tagline(answer: dict) -> str | None:
    value = answer.get("tagline")
    if not isinstance(value, str) or "\n" in value.strip():
        return None
    text = " ".join(value.split()).rstrip(".")
    if not TAGLINE_MIN_CHARS <= len(text) <= TAGLINE_MAX_CHARS:
        return None
    if FORBIDDEN.search(text) or _has_symbols(text) or "#" in text or "!" in text or "¡" in text:
        return None
    return text
