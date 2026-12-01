"""Runs the jobs the admin portal queues in ``admin_jobs``."""

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable
from typing import Any

from patobarato.admin.posts import PostError
from patobarato.admin.revalidate import RevalidateError
from patobarato.admin.users import UserError
from patobarato.core.pipeline import DraftError
from patobarato.enrich.draft_writer import DraftTextError, MissingTitleError
from patobarato.models import AdminJob
from patobarato.storage.repository import Repository

logger = logging.getLogger("patobarato.admin.jobs")

CLAIM_LIMIT = 10
# After a job, keep polling fast for this long: the admin user usually queues several in a row.
BUSY_WINDOW_SECONDS = 300.0
INTERNAL_ERROR = "Error interno del bot"
INTERRUPTED_ERROR = "Trabajo interrumpido; reinténtalo"
UNKNOWN_TYPE = "Tipo de trabajo desconocido"
TEXT_FAILED = "DeepSeek no ha podido escribir el texto; pídelo de nuevo desde el borrador"
NO_TITLE = (
    "No se pudo leer el nombre del producto en la tienda: escribe el título, guarda y pulsa "
    "«Reescribir con DeepSeek»"
)
NO_DEEPSEEK = "DeepSeek no está configurado en el bot"
NO_PUBLICATION = "Esa oferta ya no existe"
_USER_ERRORS = (PostError, DraftError, UserError, RevalidateError)


class JobRunner:
    def __init__(
        self,
        repo: Repository,
        posts: Any,
        pipeline: Any,
        users: Any,
        revalidator: Any,
        poll_seconds: float,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        idle_poll_seconds: float | None = None,
        clock: Callable[[], float] = time.monotonic,
        drafter: Any = None,
    ) -> None:
        self._repo = repo
        self._posts = posts
        self._pipeline = pipeline
        self._users = users
        self._revalidator = revalidator
        # DraftWriter, or None without a DeepSeek key: drafts then keep the store's texts.
        self._drafter = drafter
        self._poll_seconds = poll_seconds
        # Each poll is one API request (and one Supabase log line): idle, the bot polls slowly; after a
        # job it polls fast for BUSY_WINDOW_SECONDS. Without idle_poll_seconds it always polls fast.
        self._idle_poll_seconds = poll_seconds if idle_poll_seconds is None else idle_poll_seconds
        self._sleep = sleep
        self._clock = clock
        self._last_job_at: float | None = None

    async def run(self) -> None:
        try:
            interrupted = await self._repo.fail_running_jobs(INTERRUPTED_ERROR)
        except Exception:
            logger.exception("Could not fail leftover admin jobs; continuing")
        else:
            if interrupted:
                logger.warning("Marked %d interrupted admin job(s) as failed", interrupted)
        while True:
            try:
                if await self.run_once():
                    self._last_job_at = self._clock()
            except Exception:
                logger.exception("Admin job loop failed; retrying")
            await self._sleep(self.next_delay())

    def next_delay(self) -> float:
        busy = self._last_job_at is not None and self._clock() - self._last_job_at < BUSY_WINDOW_SECONDS
        return self._poll_seconds if busy else self._idle_poll_seconds

    async def run_once(self) -> int:
        jobs = await self._repo.claim_jobs(CLAIM_LIMIT)
        for job in jobs:
            await self._handle(job)
        return len(jobs)

    async def _handle(self, job: AdminJob) -> None:
        try:
            await self._handle_unsafe(job)
        except Exception:
            logger.exception("Could not record the outcome of admin job %s", job.id)

    async def _handle_unsafe(self, job: AdminJob) -> None:
        try:
            result = await self._dispatch(job)
        except _USER_ERRORS as e:
            await self._repo.finish_job(job.id, error=str(e))
        except Exception:
            logger.exception("Admin job %s (%s) failed", job.id, job.type)
            await self._repo.finish_job(job.id, error=INTERNAL_ERROR)
        else:
            await self._repo.finish_job(job.id, result=result)

    async def _dispatch(self, job: AdminJob) -> dict:
        payload = job.payload
        match job.type:
            case "create_offer_from_url":
                publication_id = await self._pipeline.create_draft(payload["url"], job.id)
                return {"publication_id": publication_id, **await self._draft_text(publication_id)}
            case "write_offer_text":
                if self._drafter is None:
                    raise UserError(NO_DEEPSEEK)
                try:
                    return await self._drafter.write(payload["publication_id"], force=True)
                except LookupError as e:
                    raise UserError(NO_PUBLICATION) from e
                except MissingTitleError as e:
                    raise UserError(NO_TITLE) from e
                except DraftTextError as e:
                    raise UserError(TEXT_FAILED) from e
            case "publish_draft":
                return await self._then_revalidate(
                    await self._posts.publish_draft(payload["publication_id"])
                )
            case "sync_post":
                return await self._then_revalidate(
                    await self._posts.sync_post(payload["publication_id"])
                )
            case "invite_user":
                return await self._users.invite(payload["email"])
            case "revoke_user":
                return await self._users.revoke(payload["user_id"])
            case "revalidate":
                await self._revalidator.revalidate()
                return {}
            case _:
                raise UserError(UNKNOWN_TYPE)

    async def _draft_text(self, publication_id: int) -> dict:
        """DeepSeek's texts for a new draft; a failure is only a note, the draft is already saved."""
        if self._drafter is None:
            return {}
        try:
            return await self._drafter.write(publication_id)
        except MissingTitleError:
            return {"text_error": NO_TITLE}
        except DraftTextError:
            return {"text_error": TEXT_FAILED}
        except Exception:
            logger.exception("Could not write the texts of draft %s", publication_id)
            return {"text_error": TEXT_FAILED}

    async def _then_revalidate(self, result: dict) -> dict:
        """The Telegram side already succeeded, so a web failure is only a note on the result."""
        try:
            await self._revalidator.revalidate()
        except RevalidateError as e:
            return {**result, "revalidate_error": str(e)}
        return result
