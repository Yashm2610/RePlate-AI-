"""Phase 9: rule-based parser, forecast, anomaly flags."""
import datetime as dt

from app.ai.forecast import MIN_HISTORY_DAYS, forecast_donations
from app.ai.parser import parse_donation_text
from app.database import SessionLocal
from app.models.enums import DonationStatus, UserRole
from app.models.models import Donation

UTC = dt.timezone.utc
NOW = dt.datetime(2026, 12, 20, 10, 0, tzinfo=UTC)


def test_parser_extracts_fields_with_evidence():
    r = parse_donation_text("40 trays of veg biryani at Grand Hall, kept hot, pickup within 3 hours", now=NOW)
    f = r["fields"]
    assert r["source"] == "rules"
    assert f["quantity"]["value"] == 40 and f["unit"]["value"] == "trays"
    assert f["food_name"]["value"] == "Veg biryani"
    assert f["category"]["value"] == "Cooked Meals" and f["category"]["evidence"].lower() == "biryani"
    assert f["temperature_requirement"]["value"] == "hot-holding"
    assert f["pickup_location"]["value"] == "Grand Hall"
    assert f["pickup_deadline"]["value"] == "2026-12-20T13:00:00Z"
    assert "storage_information" in r["missing"]  # never invented
    assert "confidence" not in str(r)


def test_parser_default_temperature_is_labelled_and_unknowns_missing():
    r = parse_donation_text("some milk cartons", now=NOW)
    assert r["fields"]["category"]["value"] == "Dairy & Refrigerated"
    assert "confirm" in r["fields"]["temperature_requirement"]["note"]
    assert "quantity" in r["missing"] and "pickup_location" in r["missing"]
    assert any("kept" in w for w in r["warnings"])


def test_parser_warns_when_window_too_long():
    r = parse_donation_text("20 kg cooked rice, hot, within 30 hours", now=NOW)
    assert r["fields"]["unit"]["value"] == "kg"
    assert any("at most 24" in w for w in r["warnings"])


def test_parse_endpoint_roles(client, factory, donor, ngo_user):
    body = {"text": "12 loaves of sourdough"}
    assert client.post("/api/ai/parse-donation", json=body, headers=factory.headers(ngo_user)).status_code == 403
    r = client.post("/api/ai/parse-donation", json=body, headers=factory.headers(donor))
    assert r.status_code == 200 and r.json()["fields"]["category"]["value"] == "Bakery & Pastry"


def _seed_history(donor, days, per_weekday):
    with SessionLocal() as s:
        for k in range(days, 0, -1):
            day = NOW - dt.timedelta(days=k)
            for i in range(per_weekday(day.weekday())):
                s.add(Donation(
                    donor_id=donor.id, donor_name="Hist", food_name=f"Bread {k}-{i}", category="Bakery & Pastry",
                    quantity=5, unit="kg", pickup_location="x", pickup_deadline=day + dt.timedelta(hours=5),
                    status=DonationStatus.DELIVERED, urgency="low", estimated_meals=10,
                    created_at=day, updated_at=day,
                ))
        s.commit()


def test_forecast_refuses_with_little_history(donor):
    _seed_history(donor, 10, lambda wd: 3)
    with SessionLocal() as db:
        r = forecast_donations(db, now=NOW)
    assert r["status"] == "insufficient_data" and r["required_days"] == MIN_HISTORY_DAYS and "forecast" not in r


def test_forecast_weekday_pattern_and_backtest(donor):
    _seed_history(donor, 42, lambda wd: 4 if wd < 5 else 1)  # busy weekdays, quiet weekends
    with SessionLocal() as db:
        r = forecast_donations(db, days=7, now=NOW)
    assert r["status"] == "ok"
    by_day = {dt.date.fromisoformat(x["date"]).weekday(): x["expected_donations"] for x in r["forecast"]}
    assert by_day[0] == 4.0 and by_day[6] == 1.0
    assert r["backtest"]["mean_absolute_error"] == 0.0 and r["backtest"]["days"] == 7


def test_anomalies_flags(client, factory, admin, donor, create_donation):
    create_donation(food_name="Vegetable Biryani Trays")
    create_donation(food_name="Veg Biryani Trays")            # near-duplicate, same donor
    create_donation(food_name="Rice sacks", category="Packaged & Canned", quantity=5000, unit="kg",
                    temperature_requirement="ambient", storage_information="Dry store")
    r = client.get("/api/ai/anomalies", headers=factory.headers(admin))
    assert r.status_code == 200
    rules = sorted(f["rule"] for f in r.json()["flags"])
    assert "possible_duplicate" in rules and "implausible_quantity" in rules
    assert client.get("/api/ai/anomalies", headers=factory.headers(donor)).status_code == 403
    assert client.get("/api/ai/forecast", headers=factory.headers(admin)).json()["status"] == "insufficient_data"
