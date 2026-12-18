"""The signed-in user's in-app notification inbox."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models.models import User
from ..schemas.schemas import MarkAllReadResult, NotificationList, NotificationOut
from ..services import notifications

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


@router.get("", response_model=NotificationList, summary="My notifications, newest first")
def list_my_notifications(
    unread_only: bool = False,
    limit: int = Query(30, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items, unread = notifications.list_notifications(db, user, unread_only=unread_only, limit=limit)
    return {"items": items, "unread_count": unread}


@router.post("/read-all", response_model=MarkAllReadResult, summary="Mark all my notifications as read")
def mark_all_read(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"updated": notifications.mark_all_read(db, user)}


@router.post("/{notification_id}/read", response_model=NotificationOut, summary="Mark one notification as read")
def mark_read(notification_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return notifications.mark_read(db, user, notification_id)
