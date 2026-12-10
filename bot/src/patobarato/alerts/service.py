"""@patobaratobot: price-drop alerts for Amazon and AliExpress products, one conversation per user.

The user sends a product link; the bot creates the product on the web if needed, answers with its price and
its page, and asks whether to follow it. On «sí» (a button or the word) it starts following it, up to
``MAX_ALERTS`` products. ``/lista`` shows the list and ``/borrar N`` removes one. The prices are re-read by the ``price_alerts`` runner (checker.py), which sends the notices.
"""

import html
import logging
import re
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal

from patobarato.core.pipeline import utcnow
from patobarato.models import ParsedOffer, TrackedProduct
from patobarato.parsing.extract import _store_links
from patobarato.parsing.links import UrlResolver
from patobarato.parsing.text import URL_RE
from patobarato.publishing.format import format_price, priced_at_line
from patobarato.publishing.web_links import deal_url
from patobarato.storage.repository import PLACEHOLDER_TITLES, Repository
from patobarato.stores.registry import StoreRegistry

logger = logging.getLogger("patobarato.alerts")

MAX_ALERTS = 10
SUPPORTED_STORES = ("amazon", "aliexpress")
COUNTRY = "ES"
STORE_NAMES = {"amazon": "Amazon", "aliexpress": "AliExpress"}

WELCOME = (
    "🦆 <b>Alertas de precio de PatoBarato</b>\n\n"
    "Envíame el enlace de un producto de <b>Amazon</b> o <b>AliExpress</b> y te aviso cuando baje de precio.\n\n"
    f"Puedes seguir hasta {MAX_ALERTS} productos:\n"
    "• Envía un enlace: te digo su precio y me dices si lo sigo.\n"
    "• /lista para ver tus productos.\n"
    "• /borrar 2 para quitar el producto número 2.\n"
    "• /ayuda para ver este mensaje."
)
NOT_UNDERSTOOD = "No te he entendido. Envíame el enlace de un producto de Amazon o AliExpress, o usa /lista o /ayuda."
UNSUPPORTED = "Ese enlace no es de un producto de Amazon España ni de AliExpress. Copia el enlace desde la página del producto."
FAILED = "Algo ha fallado al añadir el producto. Prueba de nuevo dentro de un rato."
NOTHING_PENDING = "No tengo ningún producto pendiente. Envíame el enlace del que quieras seguir."

_BORRAR_RE = re.compile(r"^/?(?:borrar|eliminar|quitar)(?:@\w+)?\s+(\d+)\s*$", re.IGNORECASE)
_COMMAND_RE = re.compile(r"^/(\w+)(?:@\w+)?\s*$")


YES_WORDS = frozenset({"si", "sí", "s", "yes", "vale", "ok", "seguir"})
NO_WORDS = frozenset({"no", "n"})
FOLLOW_DATA = "seguir"
SKIP_DATA = "no"


class Reply(str):
    """An answer that may carry inline buttons: rows of (label, callback data)."""

    buttons: tuple[tuple[str, str], ...]

    def __new__(cls, text: str, buttons: tuple[tuple[str, str], ...] = ()) -> "Reply":
        reply = super().__new__(cls, text)
        reply.buttons = buttons
        return reply


def confirm_buttons(product_id: int) -> tuple[tuple[str, str], ...]:
    return (("✅ Sí, avísame", f"{FOLLOW_DATA}:{product_id}"), ("No", f"{SKIP_DATA}:{product_id}"))


def parse_callback(data: str) -> tuple[int, bool] | None:
    """(product id, follow?) of a pressed button; None for anything else."""
    action, _, raw = data.partition(":")
    if action not in (FOLLOW_DATA, SKIP_DATA) or not raw.isdigit():
        return None
    return int(raw), action == FOLLOW_DATA


@dataclass(frozen=True)
class PendingAlert:
    product_id: int
    # The price read when the link was sent: the alert's starting price.
    price: Decimal | None


@dataclass(frozen=True)
class AlertUser:
    telegram_id: int
    chat_id: int
    username: str | None = None
    first_name: str | None = None


def _title(text: str, limit: int = 90) -> str:
    text = " ".join(text.split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


class AlertService:
    def __init__(
        self,
        repo: Repository,
        registry: StoreRegistry,
        resolver: UrlResolver,
        site_url: str,
        clock: Callable[[], datetime] = utcnow,
        max_alerts: int = MAX_ALERTS,
    ) -> None:
        self._repo = repo
        self._registry = registry
        self._resolver = resolver
        self._site_url = site_url
        self._clock = clock
        self._max = max_alerts
        # The product each user was last asked about. In memory: after a restart the buttons still work
        # (they carry the product), a typed «sí» does not.
        self._pending: dict[int, PendingAlert] = {}

    def page_url(self, store: str, asin: str, slug: str | None) -> str | None:
        return deal_url(self._site_url, store, asin, slug, preview=True) if slug else None

    async def handle(self, user: AlertUser, text: str) -> str:
        """The bot's answer (Telegram HTML) to one private message."""
        await self._repo.upsert_alert_user(user.telegram_id, user.chat_id, user.username, user.first_name)
        text = (text or "").strip()
        if match := _BORRAR_RE.match(text):
            return await self._remove(user, int(match.group(1)))
        command = _COMMAND_RE.match(text)
        name = command.group(1).lower() if command else text.lower()
        if name in ("start", "ayuda", "help"):
            return WELCOME
        if name in ("lista", "list", "mis productos"):
            return await self._list(user)
        if name in ("borrar", "eliminar", "quitar"):
            return "Indica el número del producto, por ejemplo: /borrar 2. Lo ves en /lista."
        if name in YES_WORDS or name in NO_WORDS:
            return await self.confirm(user, None, name in YES_WORDS)
        urls = URL_RE.findall(text)
        if not urls:
            return NOT_UNDERSTOOD
        try:
            return await self._preview(user, urls)
        except Exception as e:
            logger.error("Alerts: adding a product failed: %s: %s", type(e).__name__, e)
            return FAILED

    async def _preview(self, user: AlertUser, urls: list[str]) -> str:
        """Answers a product link with its price and its page, and asks whether to follow it.

        Nothing is followed yet: the alert is created by ``_confirm`` when the user says yes.
        """
        links = [
            link
            for link in await _store_links(urls, self._resolver, self._registry)
            if link.store.id in SUPPORTED_STORES and link.country == COUNTRY
        ]
        if not links:
            return UNSUPPORTED
        link = links[0]
        alerts = await self._repo.list_user_alerts(user.telegram_id)
        product_id = await self._repo.find_product_id(link.store.id, COUNTRY, link.product_id)
        if product_id is not None and any(a.product_id == product_id for a in alerts):
            return "Ya sigues ese producto. Míralo en /lista."
        fetch = getattr(link.store, "fetch_listing", link.store.fetch_price)
        try:
            quote = await fetch(link.product_id, link.canonical)
        except Exception as e:
            logger.warning("Alerts: price of %s failed: %s", link.product_id, type(e).__name__)
            quote = None
        # Without a price (the store could not be read) the product can be followed anyway: the checker
        # reads it within the hour and sets the starting price then.
        price = quote.price if quote is not None and quote.price is not None and quote.price > 0 else None
        now = self._clock()
        if product_id is None:
            title = quote.title if quote is not None and quote.title else PLACEHOLDER_TITLES[link.store.id]
            product_id = await self._repo.upsert_product(
                ParsedOffer(
                    asin=link.product_id,
                    country=COUNTRY,
                    store=link.store.id,
                    title=_title(title, 300),
                    price=price,
                    previous_price=None,
                    coupon=None,
                    hashtags=[],
                    canonical_url=link.canonical,
                    product_url=link.canonical,
                )
            )
            if quote is not None and quote.image_url:
                await self._repo.set_product_image(product_id, quote.image_url)
        else:
            title = await self._repo.get_product_title(product_id) or PLACEHOLDER_TITLES[link.store.id]
        try:
            affiliate = await link.store.affiliate_url(link.canonical, link.product_id)
        except Exception as e:
            logger.warning("Alerts: no affiliate link for %s: %s", link.product_id, type(e).__name__)
            affiliate = None
        # The product's page on the web needs this row (price and link), followed or not.
        if price is not None:
            await self._repo.upsert_product_price(
                product_id,
                checked_at=now,
                price=price,
                previous_price=quote.previous_price,
                affiliate_url=affiliate,
            )
        else:
            await self._repo.upsert_product_price(
                product_id,
                checked_at=now,
                error="PriceAlerts: no price when asked",
                affiliate_url=affiliate,
            )
        # Recorded for the admin (which products people ask about), followed or not.
        try:
            await self._repo.log_alert_request(user.telegram_id, product_id, price, now)
        except Exception as e:
            logger.info("Alerts: request not recorded (%s)", type(e).__name__)
        full = len(alerts) >= self._max
        if full:
            self._pending.pop(user.telegram_id, None)
        else:
            self._pending[user.telegram_id] = PendingAlert(product_id, price)
        store_name = STORE_NAMES[link.store.id]
        slug = await self._repo.get_product_slug(product_id)
        page = self.page_url(link.store.id, link.product_id, slug)
        lines = [html.escape(_title(title))]
        if price is not None:
            lines += [f"💶 Precio ahora: <b>{format_price(price)} €</b> en {store_name}", priced_at_line(now)]
        else:
            lines += ["", f"Ahora mismo no he podido leer el precio en {store_name}."]
        if page:
            lines += ["", f"👉 {page}"]
        if full:
            lines += [
                "",
                f"Ya sigues {self._max} productos, el máximo. Si quieres seguir este, quita alguno con /borrar "
                "y vuelve a enviarme el enlace.",
            ]
            return "\n".join(lines)
        lines += ["", "¿Quieres que te avise cuando baje de precio? Responde <b>sí</b> o <b>no</b>."]
        return Reply("\n".join(lines), buttons=confirm_buttons(product_id))

    async def confirm(self, user: AlertUser, product_id: int | None, follow: bool) -> str:
        """The answer to «¿quieres seguirlo?»: from the buttons (with their product) or a typed sí/no
        (``product_id`` None: the product last asked about)."""
        await self._repo.upsert_alert_user(user.telegram_id, user.chat_id, user.username, user.first_name)
        pending = self._pending.get(user.telegram_id)
        if product_id is None:
            if pending is None:
                return NOTHING_PENDING
            product_id = pending.product_id
        # A button pressed after a restart, or for an earlier product: followed without a starting price,
        # which the checker sets on its first reading.
        price = pending.price if pending is not None and pending.product_id == product_id else None
        if pending is not None and pending.product_id == product_id:
            del self._pending[user.telegram_id]
        if not follow:
            return "De acuerdo, no lo sigo. Si cambias de idea, envíame el enlace otra vez."
        try:
            return await self._follow(user, product_id, price)
        except Exception as e:
            logger.error("Alerts: following a product failed: %s: %s", type(e).__name__, e)
            return FAILED

    async def _follow(self, user: AlertUser, product_id: int, price: Decimal | None) -> str:
        alerts = await self._repo.list_user_alerts(user.telegram_id)
        if any(a.product_id == product_id for a in alerts):
            return "Ya sigues ese producto. Míralo en /lista."
        if len(alerts) >= self._max:
            return (
                f"Ya sigues {self._max} productos, el máximo. Quita alguno con /borrar y vuelve a enviarme "
                "el enlace."
            )
        if not await self._repo.add_price_alert(user.telegram_id, product_id, price):
            return "Ya sigues ese producto. Míralo en /lista."
        try:
            await self._repo.mark_alert_request_followed(user.telegram_id, product_id, self._clock())
        except Exception as e:
            logger.info("Alerts: request not marked as followed (%s)", type(e).__name__)
        alerts = await self._repo.list_user_alerts(user.telegram_id)
        added = next((a for a in alerts if a.product_id == product_id), None)
        lines = [f"✅ <b>Añadido a tu lista</b> ({len(alerts)}/{self._max})"]
        if added is not None:
            lines += ["", html.escape(_title(added.title))]
        lines += [
            "",
            "Te aviso en cuanto baje de precio."
            if price is not None
            else "Compruebo el precio en la próxima hora y desde entonces te aviso si baja.",
        ]
        return "\n".join(lines)

    async def _list(self, user: AlertUser) -> str:
        alerts = await self._repo.list_user_alerts(user.telegram_id)
        if not alerts:
            return "Aún no sigues ningún producto. Envíame el enlace de uno de Amazon o AliExpress."
        lines = [f"📋 <b>Tus productos</b> ({len(alerts)}/{self._max})", ""]
        for number, alert in enumerate(alerts, start=1):
            lines.append(f"<b>{number}.</b> {html.escape(_title(alert.title, 70))}")
            lines.append(f"    {_price_text(alert)} · {STORE_NAMES.get(alert.store, alert.store)}")
            page = self.page_url(alert.store, alert.asin, alert.slug)
            if page:
                lines.append(f"    {page}")
        lines += ["", "Para quitar uno: /borrar y su número, por ejemplo /borrar 1."]
        return "\n".join(lines)

    async def _remove(self, user: AlertUser, number: int) -> str:
        alerts = await self._repo.list_user_alerts(user.telegram_id)
        if not 1 <= number <= len(alerts):
            return f"No tienes ningún producto con el número {number}. Mira los números en /lista."
        alert = alerts[number - 1]
        await self._repo.delete_price_alert(user.telegram_id, alert.alert_id)
        return f"🗑️ Quitado: {html.escape(_title(alert.title, 70))}. Ya no te avisaré de su precio."


def _price_text(alert: TrackedProduct) -> str:
    price: Decimal | None = alert.price
    return f"{format_price(price)} €" if price is not None else "precio pendiente"
