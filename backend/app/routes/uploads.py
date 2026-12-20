"""Photo uploads for donations."""
from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_roles
from ..exceptions import ERROR_RESPONSES
from ..models.enums import UserRole
from ..models.models import User
from ..schemas.schemas import UploadedImageOut
from ..services import images
from ..storage import MAX_IMAGE_BYTES

router = APIRouter(prefix="/api/uploads", tags=["Uploads"], responses={k: ERROR_RESPONSES[k] for k in (401, 403, 422)})


@router.post("/images", response_model=UploadedImageOut, status_code=201,
             summary="Upload a donation photo (JPEG/PNG/WebP, max 5 MB)")
async def upload_image(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.DONOR, UserRole.ADMIN)),
):
    raw = await file.read(MAX_IMAGE_BYTES + 1)  # never read more than the limit + 1 byte
    return images.store_upload(db, user, raw)
