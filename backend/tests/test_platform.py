"""Statistics, NGO profile endpoints, health, seed data and migrations."""
import os

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import create_engine, inspect

from app.database import Base
from app.migrate import alembic_config
from app.models.enums import UserRole


def test_stats_have_no_fabricated_offsets(client):
    assert client.get("/api/statistics/impact").json() == {
        "meals_rescued": 0, "food_rescued_kg": 0.0, "carbon_offset_kg": 0.0,
        "active_donors": 0, "active_ngos": 0, "rescue_success_rate": 0.0,
    }
    assert client.get("/api/stats/dashboard").json()["active_donations"] == 0  # legacy alias still works


def test_dashboard_counts(client, factory, donor, ngo_user, create_donation):
    a, b, c = create_donation(), create_donation(), create_donation()
    client.post(f"/api/donations/{b['id']}/accept", json={}, headers=factory.headers(ngo_user))
    client.delete(f"/api/donations/{c['id']}", headers=factory.headers(donor))
    stats = client.get("/api/statistics/dashboard").json()
    assert stats["active_donations"] == 2 and stats["pending_pickups"] == 1 and stats["completed_rescues"] == 0
    assert stats["total_meals_capacity"] == a["estimated_meals"] * 2  # cancelled food is not counted


def test_ngo_listing_shape_is_backward_compatible(client, factory):
    factory.ngo(categories=["Beverages", "Cooked Meals"])
    ngo = client.get("/api/ngos").json()[0]
    assert ngo["accepted_categories"] == ["Cooked Meals", "Beverages"]
    for key in ("id", "name", "capacity", "daily_quota_meals", "refrigerated_fleet", "verification_status", "fleet_assigned"):
        assert key in ngo


def test_ngo_staff_update_own_profile_only(client, factory, ngo_user):
    other = factory.ngo()
    h = factory.headers(ngo_user)
    r = client.patch(f"/api/ngos/{ngo_user.ngo_id}", json={"availability": "busy", "daily_quota_meals": 1200}, headers=h)
    assert r.status_code == 200
    assert r.json()["availability"] == "busy" and r.json()["capacity"] == "1,200 meals/day"
    assert client.patch(f"/api/ngos/{other.id}", json={"availability": "busy"}, headers=h).status_code == 403
    # Verification is admin-only and not part of the profile update schema.
    assert client.patch(f"/api/ngos/{ngo_user.ngo_id}", json={"verification_status": "verified"}, headers=h).status_code == 422


def test_health(client):
    assert client.get("/health").json() == {"status": "healthy", "database": "ok", "redis": "not_configured"}
    assert client.get("/api/health").status_code == 200


def test_request_id_header(client):
    r = client.get("/health", headers={"X-Request-ID": "abc123"})
    assert r.headers["X-Request-ID"] == "abc123"


def test_seed_is_valid_and_idempotent(client):
    from seed import seed_database

    seed_database()
    seed_database()  # second run is a no-op
    donations = client.get("/api/donations").json()
    assert len(donations) == 11
    assert all(d["pickup_deadline"].endswith("Z") for d in donations)
    completed = [d for d in donations if d["status"] == "delivered"]
    assert len(completed) == 2
    assert client.get("/api/statistics/impact").json()["meals_rescued"] == 190

    # Seeded donations have coordinates, so proximity differs between NGOs.
    proximity = {m["score_breakdown"]["proximity_score"] for m in client.get("/api/donations/DON-8440/match-ngos").json()}
    assert len(proximity) > 1


def test_migrations_match_models(tmp_path):
    url = f"sqlite:///{(tmp_path / 'migrated.sqlite3').as_posix()}"
    cfg = alembic_config()
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")

    eng = create_engine(url)
    with eng.connect() as conn:
        assert set(inspect(conn).get_table_names()) >= set(Base.metadata.tables)
        diff = compare_metadata(MigrationContext.configure(conn, opts={"compare_type": False}), Base.metadata)
    assert diff == [], f"Models and migrations are out of sync: {diff}"

    command.downgrade(cfg, "base")
    with eng.connect() as conn:
        assert set(inspect(conn).get_table_names()) <= {"alembic_version"}
    eng.dispose()


def test_openapi_documents_security_and_errors(client):
    spec = client.get("/openapi.json").json()
    assert "OAuth2PasswordBearer" in spec["components"]["securitySchemes"]
    create = spec["paths"]["/api/donations"]["post"]
    assert {"401", "403", "409", "422"} <= set(create["responses"])
    assert "/api/donations/{donation_id}/ngo-matches" not in spec["paths"]  # legacy alias hidden from docs
