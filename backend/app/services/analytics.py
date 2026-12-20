"""Admin analytics over a time window.

Everything is computed from stored rows; nothing is projected or padded.
Impact is split by how much we actually know:

* ``delivered``: food on donations that reached ``delivered`` (RescueRecord).
  Weights in kg are exact when the donor used kg, otherwise converted with the
  published per-unit factor; meals and CO2e use the published factors.
* ``reported_recipients``: the sum of people-served numbers NGOs typed in
  when confirming delivery (only for deliveries where they reported one).
* ``pipeline_estimate``: estimated meals on donations still open or in
  progress. Not rescued yet and labelled as such.
"""
from __future__ import annotations

import datetime as dt
import statistics
from collections import Counter, defaultdict
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models.enums import ACTIVE_STATUSES, DonationStatus as S
from ..models.models import Donation, DonationStatusEvent, RescueRecord

FAILED = {S.EXPIRED, S.REJECTED}


def _day(ts: dt.datetime) -> str:
    return ts.astimezone(dt.timezone.utc).date().isoformat()


def _median_minutes(values: list[float]) -> Optional[float]:
    return round(statistics.median(values), 1) if values else None


def admin_analytics(db: Session, *, days: int = 30, now: Optional[dt.datetime] = None) -> dict:
    now = now or dt.datetime.now(dt.timezone.utc)
    start = (now - dt.timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    donations = db.execute(select(Donation).where(Donation.created_at >= start)).scalars().all()
    ids = [d.id for d in donations]

    status_counts = Counter(d.status.value for d in donations)
    by_category: dict[str, Counter] = defaultdict(Counter)
    by_area: dict[str, Counter] = defaultdict(Counter)
    for d in donations:
        bucket = "delivered" if d.status == S.DELIVERED else "failed" if d.status in FAILED else \
            "cancelled" if d.status == S.CANCELLED else "open"
        for table, key in ((by_category, d.category.value), (by_area, (d.pickup_area or "").strip() or "Unspecified")):
            table[key]["posted"] += 1
            table[key][bucket] += 1

    # Daily trend: posted by creation day, outcomes by the day the outcome event happened.
    series = {(start + dt.timedelta(days=i)).date().isoformat(): {"posted": 0, "delivered": 0, "failed": 0}
              for i in range(days)}
    for d in donations:
        k = _day(d.created_at)
        if k in series:
            series[k]["posted"] += 1

    events = db.execute(
        select(DonationStatusEvent).where(DonationStatusEvent.donation_id.in_(ids)).order_by(DonationStatusEvent.created_at)
    ).scalars().all() if ids else []
    first_at: dict[str, dict[S, dt.datetime]] = defaultdict(dict)
    for e in events:
        first_at[e.donation_id].setdefault(e.to_status, e.created_at)
        k = _day(e.created_at)
        if k in series:
            if e.to_status == S.DELIVERED:
                series[k]["delivered"] += 1
            elif e.to_status in FAILED:
                series[k]["failed"] += 1

    created = {d.id: d.created_at for d in donations}
    to_accept = [(t[S.ACCEPTED] - created[i]).total_seconds() / 60 for i, t in first_at.items() if S.ACCEPTED in t]
    to_deliver = [(t[S.DELIVERED] - t[S.ACCEPTED]).total_seconds() / 60 for t in first_at.values()
                  if S.ACCEPTED in t and S.DELIVERED in t]

    records = db.execute(select(RescueRecord).where(RescueRecord.donation_id.in_(ids))).scalars().all() if ids else []
    reported = [r.recipients_served for r in records if r.recipients_served]
    finished = sum(status_counts.get(s.value, 0) for s in (S.DELIVERED, *FAILED))

    def rows(table):
        return sorted(({"name": k, **{f: v.get(f, 0) for f in ("posted", "delivered", "failed", "cancelled", "open")}}
                       for k, v in table.items()), key=lambda r: -r["posted"])

    return {
        "window": {"days": days, "start": start.isoformat().replace("+00:00", "Z"), "end": now.isoformat().replace("+00:00", "Z")},
        "totals": {
            "posted": len(donations),
            "delivered": status_counts.get(S.DELIVERED.value, 0),
            "expired": status_counts.get(S.EXPIRED.value, 0),
            "rejected": status_counts.get(S.REJECTED.value, 0),
            "cancelled": status_counts.get(S.CANCELLED.value, 0),
            "open": sum(status_counts.get(s.value, 0) for s in ACTIVE_STATUSES),
            "success_rate": round(status_counts.get(S.DELIVERED.value, 0) / finished, 3) if finished else None,
        },
        "status_counts": dict(status_counts),
        "timing": {
            "median_minutes_to_accept": _median_minutes(to_accept),
            "median_minutes_accept_to_delivered": _median_minutes(to_deliver),
            "samples": {"accepted": len(to_accept), "delivered": len(to_deliver)},
        },
        "impact": {
            "delivered": {
                "rescues": len(records),
                "food_kg": round(sum(r.food_rescued_kg for r in records), 1),
                "meals": sum(r.meals_rescued for r in records),
                "co2e_kg": round(sum(r.carbon_saved_kg for r in records), 1),
                "basis": "Delivered donations; kg/meals/CO2e use the published conversion factors.",
            },
            "reported_recipients": {
                "people": sum(reported), "deliveries_reporting": len(reported), "deliveries_total": len(records),
                "basis": "Typed in by NGOs at delivery; deliveries without a number are not counted.",
            },
            "pipeline_estimate": {
                "meals": sum(d.estimated_meals or 0 for d in donations if d.status in ACTIVE_STATUSES),
                "basis": "Estimated meals on donations still open or in progress. Not rescued yet.",
            },
        },
        "daily": [{"date": k, **v} for k, v in series.items()],
        "by_category": rows(by_category),
        "by_area": rows(by_area)[:15],
    }
