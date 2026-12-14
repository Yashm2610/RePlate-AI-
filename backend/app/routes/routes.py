"""Aggregates all API routers (kept as the module `main.py` imports)."""
from fastapi import APIRouter

from . import admin, auth, donations, ngos, stats

router = APIRouter()
for _module in (auth, donations, ngos, stats, admin):
    router.include_router(_module.router)
