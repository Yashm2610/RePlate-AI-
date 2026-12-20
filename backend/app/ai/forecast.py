"""Donation supply forecast: a seasonal-naive baseline, reported honestly.

Method: the forecast for a future day is the average count of donations
posted on the same weekday over the previous ``LOOKBACK_WEEKS`` weeks.
Before forecasting, the same method is back-tested on the most recent
``BACKTEST_DAYS`` days of real history (predicting each day only from data
before it) and the resulting mean absolute error is returned alongside the
forecast. With too little history, no forecast is produced at all.
"""
from __future__ import annotations

import datetime as dt
from collections import Counter
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models.models import Donation

MIN_HISTORY_DAYS = 28
MIN_DONATIONS = 30
LOOKBACK_WEEKS = 4
BACKTEST_DAYS = 7


def _daily_counts(db: Session, since: dt.datetime, category: Optional[str]) -> Counter:
    stmt = select(Donation.created_at).where(Donation.created_at >= since)
    if category:
        stmt = stmt.where(Donation.category == category)
    return Counter(ts.astimezone(dt.timezone.utc).date() for ts in db.execute(stmt).scalars())


def _predict(counts: Counter, day: dt.date, first_day: dt.date) -> Optional[float]:
    samples = []
    for w in range(1, LOOKBACK_WEEKS + 1):
        d = day - dt.timedelta(weeks=w)
        if d >= first_day:
            samples.append(counts.get(d, 0))
    return sum(samples) / len(samples) if samples else None


def forecast_donations(db: Session, *, days: int = 7, category: Optional[str] = None,
                       now: Optional[dt.datetime] = None) -> dict:
    now = now or dt.datetime.now(dt.timezone.utc)
    today = now.date()
    first = db.execute(select(Donation.created_at).order_by(Donation.created_at).limit(1)).scalar_one_or_none()
    base = {
        "source": "statistics",
        "method": f"Seasonal average: same weekday over the previous {LOOKBACK_WEEKS} weeks.",
        "category": category,
    }
    if first is None:
        return {**base, "status": "insufficient_data", "days_of_history": 0, "required_days": MIN_HISTORY_DAYS,
                "message": "No donations yet."}
    first_day = first.astimezone(dt.timezone.utc).date()
    history_days = (today - first_day).days
    counts = _daily_counts(db, dt.datetime.combine(first_day, dt.time(), dt.timezone.utc), category)
    total = sum(counts.values())
    if history_days < MIN_HISTORY_DAYS or total < MIN_DONATIONS:
        return {
            **base, "status": "insufficient_data", "days_of_history": history_days, "donations_in_history": total,
            "required_days": MIN_HISTORY_DAYS, "required_donations": MIN_DONATIONS,
            "message": f"A forecast needs at least {MIN_HISTORY_DAYS} days and {MIN_DONATIONS} donations of history.",
        }

    errors = []
    for k in range(BACKTEST_DAYS, 0, -1):
        day = today - dt.timedelta(days=k)
        pred = _predict(counts, day, first_day)
        if pred is not None:
            errors.append(abs(pred - counts.get(day, 0)))
    mae = round(sum(errors) / len(errors), 2) if errors else None

    out = []
    for k in range(days):
        day = today + dt.timedelta(days=k)
        pred = _predict(counts, day, first_day)
        out.append({"date": day.isoformat(), "expected_donations": None if pred is None else round(pred, 1)})
    return {
        **base, "status": "ok", "days_of_history": history_days, "donations_in_history": total,
        "backtest": {"days": len(errors), "mean_absolute_error": mae,
                     "meaning": "Average miss, in donations per day, when this method predicted the last week."},
        "forecast": out,
    }
