"""Phase 2: refresh rotation, logout, email verification, password reset, rate limiting."""
import dataclasses
import datetime as dt
import re

import pytest

from app import deps, mailer
from app.database import SessionLocal
from app.models.enums import UserRole
from app.models.models import AuthToken, RefreshToken, User
from tests.conftest import donation_payload

PASSWORD = "correct horse battery"


def register(client, email="new.donor@example.org"):
    res = client.post("/api/auth/register", json={
        "name": "New Donor", "email": email, "password": PASSWORD, "role": "donor", "organization": "New Bistro",
    })
    assert res.status_code == 201, res.text
    return res.json()


def login(client, email, password=PASSWORD):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def bearer(tokens):
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def last_token(param):
    body = mailer.SENT_MESSAGES[-1].body
    return re.search(rf"{param}=([A-Za-z0-9_\-]+)", body).group(1)


# --------------------------------------------------------------------------- refresh tokens

def test_login_returns_refresh_token_and_stores_only_hash(client):
    tokens = register(client)
    assert tokens["refresh_token"] and tokens["refresh_expires_in"] > 0
    assert tokens["expires_in"] == 15 * 60
    with SessionLocal() as s:
        stored = [t.token_hash for t in s.query(RefreshToken).all()]
    assert stored and tokens["refresh_token"] not in stored


def test_refresh_rotates_and_old_token_is_single_use(client):
    tokens = register(client)
    res = client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert res.status_code == 200
    rotated = res.json()
    assert rotated["refresh_token"] != tokens["refresh_token"]
    assert client.get("/api/auth/me", headers=bearer(rotated)).status_code == 200

    # Reusing the rotated token is treated as theft: the whole family is revoked.
    reuse = client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert reuse.status_code == 401 and reuse.json()["code"] == "refresh_token_reused"
    after = client.post("/api/auth/refresh", json={"refresh_token": rotated["refresh_token"]})
    assert after.status_code == 401


def test_refresh_rejects_unknown_and_expired(client):
    assert client.post("/api/auth/refresh", json={"refresh_token": "x" * 43}).json()["code"] == "invalid_refresh_token"
    tokens = register(client)
    with SessionLocal() as s:
        for t in s.query(RefreshToken).all():
            t.expires_at = dt.datetime.now(dt.timezone.utc) - dt.timedelta(seconds=1)
        s.commit()
    res = client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert res.status_code == 401


def test_refresh_rejected_for_deactivated_user(client):
    tokens = register(client)
    with SessionLocal() as s:
        s.query(User).filter_by(email="new.donor@example.org").update({"is_active": False})
        s.commit()
    assert client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401


def test_logout_revokes_session_but_not_other_sessions(client):
    first = register(client)
    second = login(client, "new.donor@example.org").json()
    assert client.post("/api/auth/logout", json={"refresh_token": first["refresh_token"]}).status_code == 204
    assert client.post("/api/auth/refresh", json={"refresh_token": first["refresh_token"]}).status_code == 401
    assert client.post("/api/auth/refresh", json={"refresh_token": second["refresh_token"]}).status_code == 200
    # Unknown token: still 204 (idempotent, reveals nothing).
    assert client.post("/api/auth/logout", json={"refresh_token": "y" * 43}).status_code == 204


def test_logout_all_invalidates_access_and_refresh_tokens(client):
    first = register(client)
    second = login(client, "new.donor@example.org").json()
    assert client.post("/api/auth/logout-all", headers=bearer(first)).status_code == 204
    me = client.get("/api/auth/me", headers=bearer(second))
    assert me.status_code == 401 and me.json()["code"] == "token_revoked"
    assert client.post("/api/auth/refresh", json={"refresh_token": second["refresh_token"]}).status_code == 401
    assert login(client, "new.donor@example.org").status_code == 200


def test_demo_login_returns_refresh_token(client, factory):
    factory.user(UserRole.DONOR)  # unrelated user; demo account itself must exist
    with SessionLocal() as s:
        s.add(User(id="user-donor-01", name="Demo", email="demo@example.org", role=UserRole.DONOR, organization="Demo"))
        s.commit()
    res = client.post("/api/auth/demo-login", json={"role": "donor"})
    assert res.status_code == 200 and res.json()["refresh_token"]


# --------------------------------------------------------------------------- email verification

def test_register_sends_verification_and_verify_marks_user(client):
    tokens = register(client)
    assert tokens["user"]["email_verified"] is False
    assert mailer.SENT_MESSAGES[-1].to == "new.donor@example.org"
    raw = last_token("verify_email")
    res = client.post("/api/auth/verify-email", json={"token": raw})
    assert res.status_code == 200 and res.json()["email_verified"] is True
    # Single use.
    again = client.post("/api/auth/verify-email", json={"token": raw})
    assert again.status_code == 422 and again.json()["code"] == "invalid_token"
    with SessionLocal() as s:
        assert all(t.token_hash != raw for t in s.query(AuthToken).all())


def test_resend_verification_invalidates_previous_link(client):
    tokens = register(client)
    old = last_token("verify_email")
    assert client.post("/api/auth/resend-verification", headers=bearer(tokens)).status_code == 200
    new = last_token("verify_email")
    assert new != old
    assert client.post("/api/auth/verify-email", json={"token": old}).status_code == 422
    assert client.post("/api/auth/verify-email", json={"token": new}).status_code == 200
    res = client.post("/api/auth/resend-verification", headers=bearer(tokens))
    assert res.json()["message"] == "Email address already verified."


def test_expired_verification_token_rejected(client):
    register(client)
    raw = last_token("verify_email")
    with SessionLocal() as s:
        s.query(AuthToken).update({"expires_at": dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=1)})
        s.commit()
    assert client.post("/api/auth/verify-email", json={"token": raw}).status_code == 422


def test_unverified_user_blocked_when_verification_required(client, monkeypatch):
    monkeypatch.setattr(deps, "settings", dataclasses.replace(deps.settings, require_email_verification=True))
    tokens = register(client)
    res = client.post("/api/donations", json=donation_payload(), headers=bearer(tokens))
    assert res.status_code == 403 and res.json()["code"] == "email_not_verified"
    client.post("/api/auth/verify-email", json={"token": last_token("verify_email")})
    assert client.post("/api/donations", json=donation_payload(), headers=bearer(tokens)).status_code == 201


# --------------------------------------------------------------------------- password reset

def test_password_reset_flow(client):
    tokens = register(client)
    mailer.SENT_MESSAGES.clear()
    res = client.post("/api/auth/password-reset/request", json={"email": "NEW.donor@example.org"})
    assert res.status_code == 202
    raw = last_token("reset_password")

    weak = client.post("/api/auth/password-reset/confirm", json={"token": raw, "new_password": "short"})
    assert weak.status_code == 422
    ok = client.post("/api/auth/password-reset/confirm", json={"token": raw, "new_password": "a brand new password"})
    assert ok.status_code == 200

    assert login(client, "new.donor@example.org").status_code == 401
    assert login(client, "new.donor@example.org", "a brand new password").status_code == 200
    # Old sessions are gone, and the link is single use.
    assert client.get("/api/auth/me", headers=bearer(tokens)).status_code == 401
    assert client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401
    reuse = client.post("/api/auth/password-reset/confirm", json={"token": raw, "new_password": "another password 1"})
    assert reuse.status_code == 422


def test_password_reset_unknown_email_is_indistinguishable(client):
    res = client.post("/api/auth/password-reset/request", json={"email": "nobody@example.org"})
    assert res.status_code == 202
    assert res.json()["message"].startswith("If an account exists")
    assert mailer.SENT_MESSAGES == []


def test_password_reset_token_cannot_verify_email(client):
    register(client)
    client.post("/api/auth/password-reset/request", json={"email": "new.donor@example.org"})
    raw = last_token("reset_password")
    assert client.post("/api/auth/verify-email", json={"token": raw}).status_code == 422


def test_password_reset_requests_are_rate_limited(client):
    register(client)
    for _ in range(3):
        assert client.post("/api/auth/password-reset/request", json={"email": "new.donor@example.org"}).status_code == 202
    res = client.post("/api/auth/password-reset/request", json={"email": "new.donor@example.org"})
    assert res.status_code == 429 and int(res.headers["Retry-After"]) > 0


# --------------------------------------------------------------------------- login rate limiting

def test_login_rate_limited_after_repeated_failures(client):
    register(client)
    for _ in range(5):
        assert login(client, "new.donor@example.org", "wrong password").status_code == 401
    blocked = login(client, "new.donor@example.org")  # even the right password is refused while blocked
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "too_many_requests"
    assert int(blocked.headers["Retry-After"]) > 0


def test_successful_login_resets_email_counter(client):
    register(client)
    for _ in range(4):
        login(client, "new.donor@example.org", "wrong password")
    assert login(client, "new.donor@example.org").status_code == 200
    for _ in range(4):
        login(client, "new.donor@example.org", "wrong password")
    assert login(client, "new.donor@example.org").status_code == 200


def test_ip_limit_applies_across_accounts(client):
    # 20 failures from one IP spread over several emails trip the per-IP limit.
    for i in range(20):
        login(client, f"probe{i}@example.org", "wrong password")
    assert login(client, "someone.else@example.org", "whatever pass").status_code == 429


def test_oauth_token_endpoint_is_rate_limited(client):
    register(client)
    for _ in range(5):
        client.post("/api/auth/token", data={"username": "new.donor@example.org", "password": "nope"})
    res = client.post("/api/auth/token", data={"username": "new.donor@example.org", "password": PASSWORD})
    assert res.status_code == 429


@pytest.mark.parametrize("path", ["/api/auth/refresh", "/api/auth/logout"])
def test_token_body_validation(client, path):
    assert client.post(path, json={}).status_code == 422
