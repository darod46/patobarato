"""Prompt and checks for the short product description and category shown on the web's deal page.

Amazon forbids misleading product claims, so the text may only use what the title says: no prices,
discounts or percentages, no absolute superlatives and no claims of having tested the product.
"""

import json
import re
from dataclasses import dataclass

CATEGORIES = (
    "tecnologia",
    "hogar",
    "belleza",
    "juguetes",
    "alimentacion",
    "deporte",
    "moda",
    "bricolaje",
    "otros",
)

MIN_CHARS = 80
MAX_CHARS = 420
SHORT_MIN_CHARS = 8
SHORT_MAX_CHARS = 70
TITLE_MIN_CHARS = 20
TITLE_MAX_CHARS = 110

SYSTEM = (
    "Eres redactor de PatoBarato, una web española de ofertas. Escribes en español de España, "
    "con un tono cercano, claro y honesto. Respondes siempre con un único objeto json."
)

_EXAMPLE = {
    "short_title": "Cosori freidora de aire 5,5 L",
    "description": (
        "Una freidora de aire de 5,5 litros con cesta antiadherente, pensada para cocinar para "
        "tres o cuatro personas con muy poco aceite. Sus programas automáticos facilitan el día a día "
        "y la cesta se limpia en un momento."
    ),
    "category": "hogar",
}

# Things the text must never say. Checked after generation; a hit means the answer is discarded.
FORBIDDEN = re.compile(
    # A bare «%» is allowed: it is often a feature («95 % DCI-P3», «100 % algodón»). Discounts are caught by
    # their words and by the «-30 %» / «30 % de dto» shapes.
    r"€|\$|\beuros?\b|\bprecio|\bdescuento|\brebaj|\bahorr|\bofert|\bchollo|\bgratis\b"
    r"|-\s?\d+(?:[.,]\d+)?\s?%|\d\s?%\s*(?:de\s+)?(?:dto|menos|off)\b"
    r"|\bel mejor\b|\bla mejor\b|\blos mejores\b|\blas mejores\b|\bmejor del mercado\b"
    r"|\bn[º°o]\.?\s?1\b|\bnúmero uno\b|\bimprescindible|\binsuperable|\bincreíble|\binmejorable"
    r"|\bhemos probado\b|\blo hemos\b|\bgarantiz|\bamazon\b|\baliexpress\b"
    # Answers about the request itself («no se ha proporcionado el título…, envíame…»).
    r"|\bt[íi]tulo\b|\benv[íi]a(me|nos)\b|\bproporciona|\bno es posible\b|\bsin inventar\b",
    re.IGNORECASE,
)


# The short name may mention a store brand (Amazon Echo) but no sales talk.
SHORT_FORBIDDEN = re.compile(
    r"€|%|\$|\bprecio|\bdescuento|\brebaj|\bofert|\bchollo|\bgratis\b|\bmejor\b|\bn[º°o]\.?\s?1\b"
    r"|\bsin t[íi]tulo\b|\bproducto desconocido\b",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class ProductText:
    description: str
    category: str
    # None when the model gave no usable short name: the web keeps the full title.
    short_title: str | None = None


def build_prompt(title: str) -> str:
    rules = "\n".join(
        [
            "Escribe una descripción breve del producto para su ficha en la web, destacando sus virtudes.",
            "- Entre 2 y 3 frases, de 150 a 350 caracteres en total.",
            "- Usa solo lo que se deduce del título: qué es, para qué sirve y para quién es. "
            "No inventes medidas, potencias, materiales ni características que no aparezcan.",
            "- No hables de precios, descuentos, porcentajes, ofertas ni de la tienda.",
            "- Nada de superlativos absolutos («el mejor», «nº 1», «imprescindible») "
            "ni digas que lo hemos probado.",
            "- No repitas el título entero ni uses emojis, hashtags o comillas.",
            f"- category: una de {', '.join(CATEGORIES)}. Usa «otros» si ninguna encaja.",
            "- short_title: nombre corto del producto para la web, de 3 a 8 palabras y como mucho 60 "
            "caracteres: marca, modelo si lo hay y qué es, con el dato clave (capacidad, tamaño) si cabe. "
            "Sin adjetivos comerciales, sin listas de características y sin punto final.",
            "",
            "Devuelve solo un objeto json con las claves short_title, description y category, "
            "como en este ejemplo:",
            json.dumps(_EXAMPLE, ensure_ascii=False),
            "",
            f"Título del producto: {title}",
        ]
    )
    return rules


def parse_answer(answer: dict) -> ProductText | None:
    """The validated text, or None when the answer breaks a rule (the caller retries later)."""
    description = answer.get("description")
    if not isinstance(description, str):
        return None
    description = " ".join(description.split())
    if not MIN_CHARS <= len(description) <= MAX_CHARS or FORBIDDEN.search(description):
        return None
    category = answer.get("category")
    category = category.strip().lower() if isinstance(category, str) else ""
    if category not in CATEGORIES:
        category = "otros"
    return ProductText(description, category, _short_title(answer.get("short_title")))


def why_rejected(answer: dict) -> str | None:
    """Why ``parse_answer`` discards an answer (for the log), or None when it is usable."""
    description = answer.get("description")
    if not isinstance(description, str):
        return "sin descripción"
    description = " ".join(description.split())
    if not MIN_CHARS <= len(description) <= MAX_CHARS:
        return f"longitud {len(description)} (de {MIN_CHARS} a {MAX_CHARS})"
    found = FORBIDDEN.search(description)
    return f"texto no permitido «{found.group(0)}»" if found else None


def _short_title(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    title = " ".join(value.split()).rstrip(".")
    if not SHORT_MIN_CHARS <= len(title) <= SHORT_MAX_CHARS or SHORT_FORBIDDEN.search(title):
        return None
    return title


@dataclass(frozen=True)
class DraftText:
    """What DeepSeek writes for a draft made from a pasted link: the post title plus the web text."""

    text: ProductText
    # None when the model gave no usable title: the store's title stays.
    title: str | None = None
    # One line for the post, under the title; None when the model gave no usable one.
    tagline: str | None = None


_DRAFT_EXAMPLE = {
    "title": "Cosori freidora de aire de 5,5 L con 11 programas y cesta antiadherente",
    "tagline": "Para cocinar para tres o cuatro con muy poco aceite",
    **_EXAMPLE,
}


def build_draft_prompt(title: str) -> str:
    """Like ``build_prompt`` plus a clean title for the Telegram post (store titles are long and noisy)."""
    base = build_prompt(title)
    head = base.partition("\nDevuelve solo")[0].rstrip("\n")
    rules = "\n".join(
        [
            head,
            "- title: título para la publicación en Telegram, en español, de 40 a 100 caracteres: marca, "
            "modelo si lo hay, qué es y una o dos características clave que aparezcan en el título original. "
            "Sin precios, ofertas, emojis, mayúsculas innecesarias ni punto final.",
            "- tagline: una sola frase de 30 a 80 caracteres para acompañar al título en Telegram: para qué "
            "sirve o para quién es, sin repetir marca ni modelo, sin precios, superlativos, emojis ni punto final.",
            "",
            "Devuelve solo un objeto json con las claves title, tagline, short_title, description y category, "
            "como en este ejemplo:",
            json.dumps(_DRAFT_EXAMPLE, ensure_ascii=False),
            "",
            f"Título del producto: {title}",
        ]
    )
    return rules


def parse_draft_answer(answer: dict) -> DraftText | None:
    """The validated texts, or None when the description breaks a rule (a bad title is only dropped)."""
    text = parse_answer(answer)
    if text is None:
        return None
    from patobarato.enrich.product_facets import parse_tagline

    return DraftText(text, _title(answer.get("title")), parse_tagline(answer))


def _title(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    title = " ".join(value.split()).rstrip(".")
    if not TITLE_MIN_CHARS <= len(title) <= TITLE_MAX_CHARS or SHORT_FORBIDDEN.search(title):
        return None
    return title
