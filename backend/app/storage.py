"""Image storage: local disk (development) or any S3-compatible service
(MinIO locally, AWS S3 / Cloudflare R2 / Backblaze in production).

Uploads are validated by their *content* (magic bytes), not the filename or
the client's Content-Type, and only JPEG, PNG and WebP are accepted (no SVG:
it can carry scripts). Camera metadata (EXIF, which may include GPS) is
stripped from JPEG and PNG before storing.
"""
from __future__ import annotations

import logging
import struct
import uuid
from pathlib import Path
from typing import Optional

from .config import BACKEND_DIR, settings
from .exceptions import DomainValidationError

logger = logging.getLogger("replate.storage")

MAX_IMAGE_BYTES = 5 * 1024 * 1024
LOCAL_MEDIA_DIR = BACKEND_DIR / "uploads"


# --------------------------------------------------------------------------- validation

def sniff_image(data: bytes) -> tuple[str, str]:
    """Return (content_type, extension) or raise a validation error."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", "png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", "webp"
    raise DomainValidationError("Only JPEG, PNG or WebP photos can be uploaded.", code="unsupported_image")


def _strip_jpeg_metadata(data: bytes) -> bytes:
    """Drop APP1..APP15 segments (EXIF/XMP/GPS, ...) up to the start of scan."""
    out = bytearray(data[:2])
    i = 2
    while i + 4 <= len(data):
        if data[i] != 0xFF:
            raise DomainValidationError("This JPEG file looks damaged.", code="invalid_image")
        marker = data[i + 1]
        if marker == 0xDA:  # start of scan: copy the rest verbatim
            out += data[i:]
            return bytes(out)
        length = struct.unpack(">H", data[i + 2:i + 4])[0]
        segment = data[i:i + 2 + length]
        if not (0xE1 <= marker <= 0xEF):  # keep APP0 (JFIF) and all non-APP segments
            out += segment
        i += 2 + length
    raise DomainValidationError("This JPEG file looks damaged.", code="invalid_image")


def _strip_png_metadata(data: bytes) -> bytes:
    """Drop eXIf and textual chunks (tEXt/zTXt/iTXt), keep everything else."""
    out = bytearray(data[:8])
    i = 8
    while i + 8 <= len(data):
        length = struct.unpack(">I", data[i:i + 4])[0]
        ctype = data[i + 4:i + 8]
        chunk = data[i:i + 12 + length]
        if len(chunk) < 12 + length:
            raise DomainValidationError("This PNG file looks damaged.", code="invalid_image")
        if ctype not in (b"eXIf", b"tEXt", b"zTXt", b"iTXt"):
            out += chunk
        i += 12 + length
        if ctype == b"IEND":
            return bytes(out)
    raise DomainValidationError("This PNG file looks damaged.", code="invalid_image")


def prepare_image(data: bytes) -> tuple[bytes, str, str]:
    if not data:
        raise DomainValidationError("The file is empty.", code="invalid_image")
    if len(data) > MAX_IMAGE_BYTES:
        raise DomainValidationError("Photos must be 5 MB or smaller.", code="image_too_large")
    content_type, ext = sniff_image(data)
    if content_type == "image/jpeg":
        data = _strip_jpeg_metadata(data)
    elif content_type == "image/png":
        data = _strip_png_metadata(data)
    return data, content_type, ext


def new_key(ext: str) -> str:
    return f"donations/{uuid.uuid4().hex}.{ext}"


# --------------------------------------------------------------------------- backends

class LocalStorage:
    """Files under backend/uploads, served by the API at /media (development only)."""

    def __init__(self, root: Path = LOCAL_MEDIA_DIR, base_url: Optional[str] = None):
        self.root = root
        self.base_url = (base_url or f"{settings.api_public_url}/media").rstrip("/")

    def put(self, key: str, data: bytes, content_type: str) -> str:
        path = (self.root / key).resolve()
        if self.root.resolve() not in path.parents:
            raise ValueError("invalid key")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return self.url(key)

    def delete(self, key: str) -> None:
        (self.root / key).unlink(missing_ok=True)

    def url(self, key: str) -> str:
        return f"{self.base_url}/{key}"


class S3Storage:
    def __init__(self) -> None:
        import boto3
        from botocore.config import Config

        self.bucket = settings.s3_bucket
        self.client = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint_url or None,
            aws_access_key_id=settings.s3_access_key_id or None,
            aws_secret_access_key=settings.s3_secret_access_key or None,
            region_name=settings.s3_region or "us-east-1",
            config=Config(signature_version="s3v4", s3={"addressing_style": "path"},
                          connect_timeout=3, read_timeout=10, retries={"max_attempts": 2}),
        )
        self.base_url = settings.s3_public_base_url.rstrip("/")

    def put(self, key: str, data: bytes, content_type: str) -> str:
        self.client.put_object(
            Bucket=self.bucket, Key=key, Body=data, ContentType=content_type,
            CacheControl="public, max-age=31536000, immutable",
        )
        return self.url(key)

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)

    def url(self, key: str) -> str:
        return f"{self.base_url}/{key}"


_storage = None


def get_storage():
    """The configured image store. STORAGE_BACKEND=none (e.g. a read-only serverless
    filesystem with no S3 configured) turns photo uploads off with a clear error."""
    global _storage
    if _storage is None and settings.storage_backend == "none":
        from .exceptions import ServiceUnavailableError

        raise ServiceUnavailableError(
            "Photo uploads are not set up on this server yet. You can still post the donation without a photo.",
            code="uploads_disabled",
        )
    if _storage is None:
        _storage = S3Storage() if settings.storage_backend == "s3" else LocalStorage()
    return _storage


def reset_storage(instance=None) -> None:
    global _storage
    _storage = instance
