"""Phase 8: photo uploads (validation, metadata stripping, attach, cleanup)."""
import datetime as dt
import struct
import zlib

import pytest
from sqlalchemy import select

from app.database import SessionLocal
from app.models.enums import UserRole
from app.models.models import UploadedImage
from app.services import images
from app.storage import LocalStorage, MAX_IMAGE_BYTES, reset_storage

UTC = dt.timezone.utc

JPEG = (b"\xff\xd8"                                   # SOI
        + b"\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"  # APP0
        + b"\xff\xe1\x00\x16Exif\x00\x00GPS-LAT-51.5N\x00"                 # APP1 (EXIF with "GPS")
        + b"\xff\xdb\x00\x04\x00\x00"                  # DQT (dummy)
        + b"\xff\xda\x00\x02" + b"scan-data" + b"\xff\xd9")


def _png(extra_chunks=b""):
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    ihdr = chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
    idat = chunk(b"IDAT", zlib.compress(b"\x00\xff\x00\x00"))
    return b"\x89PNG\r\n\x1a\n" + ihdr + extra_chunks + idat + chunk(b"IEND", b"")


def _text_chunk():
    d = b"Comment\x00secret location"
    return struct.pack(">I", len(d)) + b"tEXt" + d + struct.pack(">I", zlib.crc32(b"tEXt" + d) & 0xFFFFFFFF)


@pytest.fixture
def store(tmp_path):
    s = LocalStorage(root=tmp_path, base_url="http://test/media")
    reset_storage(s)
    yield s
    reset_storage(None)


def _upload(client, factory, user, data, name="photo.jpg", ctype="image/jpeg"):
    return client.post("/api/uploads/images", files={"file": (name, data, ctype)}, headers=factory.headers(user))


def test_jpeg_upload_strips_exif(client, factory, donor, store, tmp_path):
    r = _upload(client, factory, donor, JPEG)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["content_type"] == "image/jpeg" and body["url"].startswith("http://test/media/donations/")
    saved = next(tmp_path.rglob("*.jpg")).read_bytes()
    assert b"GPS-LAT" not in saved and b"Exif" not in saved
    assert saved.startswith(b"\xff\xd8\xff\xe0") and b"scan-data" in saved


def test_png_text_chunks_removed(client, factory, donor, store, tmp_path):
    r = _upload(client, factory, donor, _png(_text_chunk()), "p.png", "image/png")
    assert r.status_code == 201
    saved = next(tmp_path.rglob("*.png")).read_bytes()
    assert b"secret location" not in saved and saved.endswith(b"IEND\xaeB`\x82")


@pytest.mark.parametrize("data,code", [
    (b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>", "unsupported_image"),
    (b"GIF89a....", "unsupported_image"),
    (b"", "invalid_image"),
    (b"\xff\xd8\xff" + b"0" * MAX_IMAGE_BYTES, "image_too_large"),
])
def test_rejects_bad_files(client, factory, donor, store, data, code):
    # Filename and client content-type lie on purpose: content decides.
    r = _upload(client, factory, donor, data, "evil.jpg", "image/jpeg")
    assert r.status_code == 422 and r.json()["code"] == code


def test_ngo_cannot_upload(client, factory, ngo_user, store):
    assert _upload(client, factory, ngo_user, JPEG).status_code == 403
    assert client.post("/api/uploads/images", files={"file": ("a.jpg", JPEG, "image/jpeg")}).status_code == 401


def test_attach_replace_and_cleanup(client, factory, donor, store, create_donation, tmp_path):
    first = _upload(client, factory, donor, JPEG).json()
    d = create_donation(image_url=first["url"])
    with SessionLocal() as db:
        assert db.get(UploadedImage, first["id"]).donation_id == d["id"]

    second = _upload(client, factory, donor, _png(), "b.png", "image/png").json()
    r = client.patch(f"/api/donations/{d['id']}", json={"image_url": second["url"]}, headers=factory.headers(donor))
    assert r.status_code == 200
    with SessionLocal() as db:
        assert db.get(UploadedImage, first["id"]).donation_id is None
        assert db.get(UploadedImage, second["id"]).donation_id == d["id"]

    with SessionLocal() as db:  # too young to delete
        assert images.cleanup_orphans(db) == 0
        later = dt.datetime.now(UTC) + dt.timedelta(hours=25)
        assert images.cleanup_orphans(db, now=later) == 1
        assert db.get(UploadedImage, first["id"]) is None and db.get(UploadedImage, second["id"]) is not None
    assert len(list(tmp_path.rglob("*.jpg"))) == 0 and len(list(tmp_path.rglob("*.png"))) == 1


def test_cannot_attach_someone_elses_upload(client, factory, donor, store, create_donation):
    other = factory.user(UserRole.DONOR)
    theirs = _upload(client, factory, other, JPEG).json()
    d = create_donation(image_url=theirs["url"])  # created by `donor`
    with SessionLocal() as db:
        assert db.get(UploadedImage, theirs["id"]).donation_id is None
        assert d["id"] not in [i.donation_id for i in db.execute(select(UploadedImage)).scalars()]


def test_uploaded_file_is_served(client, factory, donor, tmp_path):
    from app.storage import LOCAL_MEDIA_DIR
    reset_storage(None)
    try:
        r = _upload(client, factory, donor, JPEG).json()
        path = r["url"].split("/media/", 1)[1]
        got = client.get(f"/media/{path}")
        assert got.status_code == 200 and got.content.startswith(b"\xff\xd8")
    finally:
        with SessionLocal() as db:
            img = db.get(UploadedImage, r["id"])
            (LOCAL_MEDIA_DIR / img.key).unlink(missing_ok=True)


def test_uploads_disabled_returns_clear_error(client, factory, donor, monkeypatch):
    """STORAGE_BACKEND=none (serverless without S3): a 503 the UI can show, and cleanup is a no-op."""
    import dataclasses

    from app import storage
    from app.config import settings
    off = dataclasses.replace(settings, storage_backend="none")
    reset_storage(None)
    monkeypatch.setattr(storage, "settings", off)
    monkeypatch.setattr(images, "settings", off)
    r = _upload(client, factory, donor, JPEG)
    assert r.status_code == 503 and r.json()["code"] == "uploads_disabled"
    assert "without a photo" in r.json()["detail"]
    with SessionLocal() as db:
        assert images.cleanup_orphans(db) == 0
