"""Photo uploads: store, attach to donations, clean up orphans."""
from __future__ import annotations

import datetime as dt
import logging
from typing import Optional

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from ..config import settings
from ..database import utcnow
from ..models.enums import UserRole
from ..models.models import Donation, UploadedImage, User, new_id
from ..storage import get_storage, new_key, prepare_image

logger = logging.getLogger("replate.images")

ORPHAN_GRACE = dt.timedelta(hours=24)


def store_upload(db: Session, user: User, raw: bytes) -> UploadedImage:
    data, content_type, ext = prepare_image(raw)
    key = new_key(ext)
    url = get_storage().put(key, data, content_type)
    image = UploadedImage(
        id=new_id("IMG"), key=key, url=url, owner_user_id=user.id,
        content_type=content_type, size_bytes=len(data), created_at=utcnow(),
    )
    db.add(image)
    db.commit()
    return image


def sync_donation_image(db: Session, donation: Donation, actor: User) -> None:
    """Link the donation's current image_url to its upload (if it is one of
    ours) and release any upload it no longer uses. Caller commits."""
    db.execute(
        update(UploadedImage)
        .where(UploadedImage.donation_id == donation.id, UploadedImage.url != (donation.image_url or ""))
        .values(donation_id=None)
    )
    if not donation.image_url:
        return
    image = db.execute(select(UploadedImage).where(UploadedImage.url == donation.image_url)).scalar_one_or_none()
    if image is None or image.donation_id not in (None, donation.id):
        return
    # Only the uploader (or an admin) may attach a photo, so nobody can claim someone else's upload.
    if image.owner_user_id in (actor.id, donation.donor_id) or actor.role == UserRole.ADMIN:
        image.donation_id = donation.id


def cleanup_orphans(db: Session, now: Optional[dt.datetime] = None) -> int:
    if settings.storage_backend == "none":
        return 0  # nothing can have been uploaded
    now = now or utcnow()
    orphans = db.execute(
        select(UploadedImage).where(UploadedImage.donation_id.is_(None), UploadedImage.created_at < now - ORPHAN_GRACE)
    ).scalars().all()
    removed = 0
    storage = get_storage()
    for image in orphans:
        still_used = db.execute(select(Donation.id).where(Donation.image_url == image.url).limit(1)).first()
        if still_used:
            image.donation_id = still_used[0]
            continue
        try:
            storage.delete(image.key)
        except Exception:  # noqa: BLE001 - keep the row, retry next run
            logger.exception("Could not delete %s", image.key)
            continue
        db.delete(image)
        removed += 1
    db.commit()
    return removed
