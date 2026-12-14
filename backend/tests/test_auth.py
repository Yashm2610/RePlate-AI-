import dataclasses
import datetime as dt

import jwt

from app.config import settings
from app.models.enums import UserRole
from app.routes import auth as auth_routes
from app.security import hash_password, verify_password

NGO_DETAILS = {
    "address": "1 Relief Road",
    "contact_person": "Asha Rao",
    "phone": "+91 98765 43210",
    "capacity_meals_per_day": 300,
    "accepted_categories": ["Cooked Meals", "Bakery & Pastry"],
    "latitude": 37.78,
    "longitude": -122.41,
}


def register(client, **overrides):
    body = {
        "name": "Priya Shah",
        "email": "Priya@Example.org",
        "password": "correct-horse-42",
        "role": "donor",
        "organization": "Shah Caterers",
    }
    body.update(overrides)
    return client.post("/api/auth/register", json=body)


def test_password_hashing_roundtrip():
    stored = hash_password("s3cret-pass")
    assert "s3cret-pass" not in stored
    assert verify_password("s3cret-pass", stored)
    assert not verify_password("wrong", stored)
    assert not verify_password("anything", None)
    assert not verify_password("anything", "garbage")


def test_register_donor_then_login_and_me(client):
    r = register(client)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["email"] == "priya@example.org"  # normalised
    assert body["user"]["role"] == "donor"

    login = client.post("/api/auth/login", json={"email": "PRIYA@example.org", "password": "correct-horse-42"})
    assert login.status_code == 200
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {login.json()['access_token']}"})
    assert me.json()["organization"] == "Shah Caterers"


def test_oauth2_token_endpoint_for_swagger(client):
    register(client)
    r = client.post("/api/auth/token", data={"username": "priya@example.org", "password": "correct-horse-42"})
    assert r.status_code == 200
    assert r.json()["token_type"] == "bearer"


def test_duplicate_email_rejected(client):
    assert register(client).status_code == 201
    r = register(client, organization="Another Org")
    assert r.status_code == 409
    assert r.json()["code"] == "email_taken"


def test_admin_cannot_self_register(client):
    assert register(client, role="admin").status_code == 422


def test_weak_or_malformed_input_rejected(client):
    assert register(client, password="short").status_code == 422
    assert register(client, password="aaaaaaaaaa").status_code == 422
    assert register(client, email="not-an-email").status_code == 422
    assert register(client, role="ngo").status_code == 422  # missing ngo details
    assert register(client, ngo=NGO_DETAILS).status_code == 422  # ngo details on donor


def test_login_errors_do_not_reveal_which_part_was_wrong(client):
    register(client)
    wrong_pw = client.post("/api/auth/login", json={"email": "priya@example.org", "password": "nope-nope-1"})
    unknown = client.post("/api/auth/login", json={"email": "ghost@example.org", "password": "nope-nope-1"})
    assert wrong_pw.status_code == unknown.status_code == 401
    assert wrong_pw.json() == unknown.json()


def test_ngo_registration_starts_pending_and_needs_admin_verification(client, factory, admin, create_donation):
    r = register(client, email="ngo@example.org", role="ngo", organization="Hope Kitchen", ngo=NGO_DETAILS)
    assert r.status_code == 201, r.text
    ngo_user = r.json()
    headers = {"Authorization": f"Bearer {ngo_user['access_token']}"}
    ngo_id = ngo_user["user"]["ngo_id"]
    assert client.get(f"/api/ngos/{ngo_id}").json()["verification_status"] == "pending"

    donation = create_donation()
    blocked = client.post(f"/api/donations/{donation['id']}/accept", json={}, headers=headers)
    assert blocked.status_code == 403
    assert blocked.json()["code"] == "ngo_not_verified"

    # Only admins may verify.
    assert client.patch(f"/api/admin/ngos/{ngo_id}/verification", json={"verification_status": "verified"},
                        headers=headers).status_code == 403
    ok = client.patch(f"/api/admin/ngos/{ngo_id}/verification", json={"verification_status": "verified"},
                      headers=factory.headers(admin))
    assert ok.status_code == 200
    assert client.post(f"/api/donations/{donation['id']}/accept", json={}, headers=headers).status_code == 200


def test_invalid_expired_and_tampered_tokens(client, donor):
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer not-a-jwt"}).json()["code"] == "invalid_token"

    now = dt.datetime.now(dt.timezone.utc)
    expired = jwt.encode(
        {"sub": donor.id, "role": "donor", "iat": now - dt.timedelta(hours=2), "exp": now - dt.timedelta(hours=1), "iss": "replate-ai"},
        settings.jwt_secret, algorithm="HS256",
    )
    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"})
    assert r.status_code == 401 and r.json()["code"] == "token_expired"

    forged = jwt.encode(
        {"sub": donor.id, "role": "admin", "iat": now, "exp": now + dt.timedelta(hours=1), "iss": "replate-ai"},
        "a-different-secret-of-sufficient-length-1234", algorithm="HS256",
    )
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_role_in_token_is_not_trusted_over_database(client, factory, donor):
    # A token claiming "admin" for a donor account still acts as a donor.
    from app.security import create_access_token

    token, _ = create_access_token(donor.id, "admin")
    r = client.post("/api/admin/expiry/run", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403


def test_deactivated_user_is_rejected(client, factory, donor, db):
    headers = factory.headers(donor)
    user = db.get(type(donor), donor.id)
    user.is_active = False
    db.commit()
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_demo_login(client, factory):
    factory.user(UserRole.DONOR)  # no seeded demo accounts in this test
    r = client.post("/api/auth/demo-login", json={"role": "donor"})
    assert r.status_code == 404  # demo account id not present


def test_demo_login_disabled_outside_demo_mode(client, monkeypatch):
    monkeypatch.setattr(auth_routes, "settings", dataclasses.replace(settings, demo_mode=False))
    assert client.post("/api/auth/demo-login", json={"role": "admin"}).status_code == 404


def test_demo_login_with_seed(client):
    from seed import seed_database

    seed_database()
    r = client.post("/api/auth/demo-login", json={"role": "ngo"})
    assert r.status_code == 200
    assert r.json()["user"]["ngo_id"] == "NGO-102"
