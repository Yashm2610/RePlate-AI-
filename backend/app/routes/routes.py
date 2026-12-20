"""Aggregates all API routers (kept as the module `main.py` imports)."""
from fastapi import APIRouter

from .. import realtime
from . import admin, auth, donations, ngos, notifications, stats, uploads

router = APIRouter()
for _module in (auth, donations, ngos, stats, admin, notifications, uploads):
    router.include_router(_module.router)
router.include_router(realtime.router, prefix="/api")
