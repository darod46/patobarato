"""Telethon glue for @patobaratobot: private messages in, the service's answer out."""

import logging

from telethon import Button, TelegramClient, events
from telethon.errors import InputUserDeactivatedError, UserIsBlockedError

from patobarato.alerts.checker import UserBlocked
from patobarato.alerts.service import AlertService, AlertUser, parse_callback

logger = logging.getLogger("patobarato.alerts_bot")


def inline_buttons(reply: str):
    """The inline keyboard of an answer (one row), or None for a plain one."""
    buttons = getattr(reply, "buttons", ())
    return [[Button.inline(label, data.encode()) for label, data in buttons]] if buttons else None


async def _user(event) -> AlertUser:  # pragma: no cover - thin Telethon wrapper
    sender = await event.get_sender()
    return AlertUser(
        telegram_id=event.sender_id,
        chat_id=event.chat_id,
        username=getattr(sender, "username", None),
        first_name=getattr(sender, "first_name", None),
    )


def register_handlers(client: TelegramClient, service: AlertService) -> None:
    @client.on(events.NewMessage(incoming=True, func=lambda e: e.is_private))
    async def on_message(event) -> None:  # pragma: no cover - thin Telethon wrapper
        reply = await service.handle(await _user(event), event.raw_text or "")
        await event.respond(reply, parse_mode="html", link_preview=False, buttons=inline_buttons(reply))

    @client.on(events.CallbackQuery)
    async def on_button(event) -> None:  # pragma: no cover - thin Telethon wrapper
        parsed = parse_callback((event.data or b"").decode(errors="ignore"))
        if parsed is None:
            await event.answer()
            return
        product_id, follow = parsed
        reply = await service.confirm(await _user(event), product_id, follow)
        await event.answer()
        try:
            # The question is answered: its buttons go away.
            await event.edit(buttons=None)
        except Exception as e:
            logger.info("Alerts: could not remove the buttons (%s)", type(e).__name__)
        await event.respond(reply, parse_mode="html", link_preview=False)


def make_sender(client: TelegramClient):
    async def send(chat_id: int, text: str) -> None:  # pragma: no cover - thin Telethon wrapper
        try:
            await client.send_message(chat_id, text, parse_mode="html", link_preview=True)
        except (UserIsBlockedError, InputUserDeactivatedError) as e:
            raise UserBlocked(str(e)) from e

    return send
