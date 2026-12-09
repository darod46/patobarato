"""Downloads a product image URL into bytes to attach to a post (last-resort photo).

The URL comes from store pages (og:image, PrecioReal…), so it is untrusted:
only https, a few redirects, and never a host that resolves to a private,
loopback, link-local or reserved address.
"""

import asyncio
import io
import ipaddress
import logging
import socket
from collections.abc import Awaitable, Callable
from urllib.parse import urljoin, urlparse

import httpx

logger = logging.getLogger("patobarato.photo")

MAX_PHOTO_BYTES = 5 * 1024 * 1024
PHOTO_TIMEOUT_SECONDS = 15.0
MAX_PHOTO_REDIRECTS = 3
# Formats Telegram reliably accepts as a photo (the publisher sends them as "photo.jpg").
PHOTO_TYPES = frozenset({"image/jpeg", "image/jpg", "image/png"})
# Formats store CDNs like to serve (AliExpress, often under a .jpg URL): converted to JPEG first.
CONVERTED_TYPES = frozenset({"image/webp", "image/avif"})
# JPEG or PNG when the server can choose; anything else only as a last resort.
ACCEPT = "image/jpeg,image/png;q=0.9,image/webp;q=0.5,*/*;q=0.1"
JPEG_QUALITY = 90

HostResolver = Callable[[str], Awaitable[list[str]]]


async def resolve_host(host: str) -> list[str]:
    """The host's IP addresses (empty if it does not resolve)."""
    try:
        infos = await asyncio.get_running_loop().getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except OSError:
        return []
    return [info[4][0] for info in infos]


def _is_public(address: str) -> bool:
    ip = ipaddress.ip_address(address.split("%", 1)[0])
    return not (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_reserved
        or ip.is_multicast
        or ip.is_unspecified
    )


async def _unsafe_reason(url: str, resolve: HostResolver) -> str | None:
    parts = urlparse(url)
    if parts.scheme != "https":
        return f"scheme {parts.scheme!r}"
    host = parts.hostname
    if not host:
        return "no host"
    try:
        addresses = [str(ipaddress.ip_address(host))]
    except ValueError:
        addresses = await resolve(host)
    if not addresses:
        return "host does not resolve"
    try:
        if not all(_is_public(a) for a in addresses):
            return "non-public address"
    except ValueError:
        return "bad address"
    return None


async def download_photo(
    http: httpx.AsyncClient,
    url: str,
    max_bytes: int = MAX_PHOTO_BYTES,
    timeout: float = PHOTO_TIMEOUT_SECONDS,
    max_redirects: int = MAX_PHOTO_REDIRECTS,
    resolve_host: HostResolver = resolve_host,
) -> bytes | None:
    """The image at ``url``, or None if unsafe, not a photo, too big or unreachable."""
    current = url
    try:
        for _ in range(max_redirects + 1):
            reason = await _unsafe_reason(current, resolve_host)
            if reason is not None:
                logger.warning("Photo %s not downloaded: %s", current, reason)
                return None
            async with http.stream(
                "GET", current, follow_redirects=False, timeout=timeout, headers={"Accept": ACCEPT}
            ) as response:
                if response.is_redirect:
                    location = response.headers.get("Location")
                    if not location:
                        logger.warning("Photo %s not downloaded: redirect without location", current)
                        return None
                    current = urljoin(current, location)
                    continue
                return await _read_photo(response, current, max_bytes)
    except (httpx.HTTPError, httpx.InvalidURL, ValueError) as exc:
        # Only the exception type and message: no traceback for a routine miss.
        logger.warning("Photo %s not downloaded: %s: %s", current, type(exc).__name__, exc)
        return None
    logger.warning("Photo %s not downloaded: more than %d redirects", url, max_redirects)
    return None


async def _read_photo(response: httpx.Response, url: str, max_bytes: int) -> bytes | None:
    if response.status_code != 200:
        logger.warning("Photo %s not downloaded: HTTP %s", url, response.status_code)
        return None
    content_type = response.headers.get("Content-Type", "").split(";")[0].strip().lower()
    if content_type not in PHOTO_TYPES and content_type not in CONVERTED_TYPES:
        logger.warning("Photo %s not downloaded: content type %r", url, content_type)
        return None
    length = response.headers.get("Content-Length")
    if length is not None and length.isdigit() and int(length) > max_bytes:
        logger.warning("Photo %s not downloaded: %s bytes", url, length)
        return None
    data = bytearray()
    async for chunk in response.aiter_bytes():
        data.extend(chunk)
        if len(data) > max_bytes:
            logger.warning("Photo %s not downloaded: over %d bytes", url, max_bytes)
            return None
    if not data:
        return None
    photo = bytes(data)
    # The content type is not to be trusted: a CDN may send WebP under «image/jpeg».
    if content_type in CONVERTED_TYPES or _is_webp_or_avif(photo):
        return _to_jpeg(photo, url)
    return photo


def _is_webp_or_avif(data: bytes) -> bool:
    return (data[:4] == b"RIFF" and data[8:12] == b"WEBP") or data[4:12] in (b"ftypavif", b"ftypavis")


def _to_jpeg(data: bytes, url: str) -> bytes | None:
    """The image as a JPEG Telegram accepts, or None when it cannot be read."""
    try:
        from PIL import Image

        with Image.open(io.BytesIO(data)) as image:
            image.load()
            if image.mode in ("RGBA", "LA", "P"):
                # Transparent areas become white, like a product photo's background.
                rgba = image.convert("RGBA")
                flat = Image.new("RGB", rgba.size, (255, 255, 255))
                flat.paste(rgba, mask=rgba.split()[-1])
                image = flat
            else:
                image = image.convert("RGB")
            out = io.BytesIO()
            image.save(out, "JPEG", quality=JPEG_QUALITY)
            return out.getvalue()
    except Exception as exc:
        logger.warning("Photo %s could not be converted to JPEG: %s", url, type(exc).__name__)
        return None
