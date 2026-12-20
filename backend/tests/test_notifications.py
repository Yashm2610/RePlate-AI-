"""Phase 5: notifications inbox, transactional outbox, WebSocket hub."""
import asyncio

import pytest
from sqlalchemy import select
from starlette.websockets import WebSocketDisconnect

from app.database import SessionLocal
from app.models.enums import UserRole
from app.models.models import Notification, OutboxEvent
from app.realtime import Hub, OutboxDispatcher
from app.security import create_access_token

PASS = {"passed": True, "packaging_intact": True, "appearance_ok": True, "temperature_c": 4.0, "notes": ""}


def _inbox(client, factory, user, **params):
    r = client.get("/api/notifications", params=params, headers=factory.headers(user))
    assert r.status_code == 200, r.text
    return r.json()


def _outbox(topic=None):
    with SessionLocal() as s:
        stmt = select(OutboxEvent).order_by(OutboxEvent.id)
        if topic:
            stmt = stmt.where(OutboxEvent.topic == topic)
        return [(e.topic, e.payload) for e in s.execute(stmt).scalars()]


def test_offer_notifies_ngo_staff_not_the_actor(client, factory, donor, create_donation):
    ngo = factory.ngo()
    ngo_user = factory.user(UserRole.NGO, ngo=ngo)
    colleague = factory.user(UserRole.NGO, ngo=ngo)
    d = create_donation()
    client.post(f"/api/donations/{d['id']}/offer", json={"ngo_id": ngo_user.ngo_id}, headers=factory.headers(donor))

    for staff in (ngo_user, colleague):
        inbox = _inbox(client, factory, staff)
        assert inbox["unread_count"] == 1
        n = inbox["items"][0]
        assert n["kind"] == "matched" and n["donation_id"] == d["id"]
        assert n["title"] == f"New offer: {d['food_name']}"
    assert _inbox(client, factory, donor)["unread_count"] == 0  # the donor acted


def test_full_rescue_notifies_donor_at_each_step(client, factory, donor, ngo_user, create_donation):
    d = create_donation()
    h = factory.headers(ngo_user)
    client.post(f"/api/donations/{d['id']}/accept", json={}, headers=h)
    client.post(f"/api/donations/{d['id']}/pickup", json=PASS, headers=h)
    client.post(f"/api/donations/{d['id']}/deliver", json={"recipients_served": 30}, headers=h)

    inbox = _inbox(client, factory, donor)
    assert sorted(n["kind"] for n in inbox["items"]) == ["accepted", "delivered", "picked_up"]
    delivered = next(n for n in inbox["items"] if n["kind"] == "delivered")
    assert "30 people served" in delivered["body"]
    assert _inbox(client, factory, ngo_user)["unread_count"] == 0  # NGO did every step itself


def test_withdrawn_offer_notifies_the_ngo(client, factory, donor, ngo_user, create_donation):
    d = create_donation()
    client.post(f"/api/donations/{d['id']}/offer", json={"ngo_id": ngo_user.ngo_id}, headers=factory.headers(donor))
    client.post(f"/api/donations/{d['id']}/decline", json={}, headers=factory.headers(donor))
    kinds = [n["kind"] for n in _inbox(client, factory, ngo_user)["items"]]
    assert "available" in kinds  # "Offer closed" reaches the NGO even though the match was cleared


def test_cancel_notifies_claiming_ngo(client, factory, donor, ngo_user, create_donation):
    d = create_donation()
    client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    r = client.patch(f"/api/donations/{d['id']}/status", json={"status": "cancelled"}, headers=factory.headers(donor))
    assert r.status_code == 200, r.text
    items = _inbox(client, factory, ngo_user)["items"]
    assert items[0]["kind"] == "cancelled"


def test_mark_read_and_ownership(client, factory, donor, ngo_user, create_donation):
    d = create_donation()
    client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    n = _inbox(client, factory, donor)["items"][0]

    r = client.post(f"/api/notifications/{n['id']}/read", headers=factory.headers(ngo_user))
    assert r.status_code == 404  # not theirs
    r = client.post(f"/api/notifications/{n['id']}/read", headers=factory.headers(donor))
    assert r.status_code == 200 and r.json()["read_at"]
    assert _inbox(client, factory, donor)["unread_count"] == 0
    assert _inbox(client, factory, donor, unread_only=True)["items"] == []
    assert client.get("/api/notifications").status_code == 401


def test_mark_all_read(client, factory, donor, ngo_user, create_donation):
    for _ in range(2):
        d = create_donation()
        client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    assert _inbox(client, factory, donor)["unread_count"] == 2
    r = client.post("/api/notifications/read-all", headers=factory.headers(donor))
    assert r.json() == {"updated": 2}
    assert _inbox(client, factory, donor)["unread_count"] == 0


def test_outbox_written_with_change_and_not_on_failed_claim(client, factory, donor, ngo_user, create_donation):
    d = create_donation()
    created = _outbox("donation.changed")
    assert created[-1][1]["donation_id"] == d["id"] and created[-1][1]["change"] == "created"

    client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    before = len(_outbox())
    with SessionLocal() as s:
        notes_before = len(s.execute(select(Notification)).scalars().all())

    rival = factory.user(UserRole.NGO)
    r = client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(rival))
    assert r.status_code in (409, 422)
    assert len(_outbox()) == before  # rejected change leaves no events
    with SessionLocal() as s:
        assert len(s.execute(select(Notification)).scalars().all()) == notes_before

    changed = _outbox("donation.changed")[-1][1]
    assert changed["status"] == "accepted" and changed["from_status"] == "available"


def test_edit_publishes_change(client, factory, donor, create_donation):
    d = create_donation()
    client.patch(f"/api/donations/{d['id']}", json={"quantity": 12}, headers=factory.headers(donor))
    assert _outbox("donation.changed")[-1][1]["change"] == "edited"


# --------------------------------------------------------------------------- hub + dispatcher

class FakeSocket:
    def __init__(self, fail=False):
        self.sent = []
        self.fail = fail

    async def send_json(self, message):
        if self.fail:
            raise RuntimeError("closed")
        self.sent.append(message)


def test_dispatcher_routes_notifications_privately_and_changes_to_all(client, factory, donor, ngo_user, create_donation):
    hub = Hub()
    donor_ws, ngo_ws, stranger_ws, dead_ws = FakeSocket(), FakeSocket(), FakeSocket(), FakeSocket(fail=True)
    hub.add(donor.id, donor_ws)
    hub.add(ngo_user.id, ngo_ws)
    hub.add("USR-STRANGER", stranger_ws)
    hub.add("USR-STRANGER", dead_ws)

    dispatcher = OutboxDispatcher(hub)
    asyncio.run(dispatcher.dispatch_once())  # first call only sets the cursor
    d = create_donation()
    client.post(f"/api/donations/{d['id']}/accept", json={}, headers=factory.headers(ngo_user))
    delivered = asyncio.run(dispatcher.dispatch_once())
    assert delivered >= 3  # created change + accepted notification + accepted change

    donor_types = [m["type"] for m in donor_ws.sent]
    assert "notification" in donor_types
    assert donor_ws.sent[donor_types.index("notification")]["notification"]["kind"] == "accepted"
    assert all(m["type"] == "donation.changed" for m in ngo_ws.sent)  # NGO acted: no notification
    assert all(m["type"] == "donation.changed" for m in stranger_ws.sent)
    assert all("donor_id" not in m for m in stranger_ws.sent)
    assert hub.connection_count == 3  # the broken socket was dropped

    assert asyncio.run(dispatcher.dispatch_once()) == 0  # cursor advanced: nothing re-sent


# --------------------------------------------------------------------------- websocket endpoint

def test_websocket_auth_ping_and_registration(client, donor):
    from app.realtime import hub

    token, _ = create_access_token(donor.id, donor.role.value)
    with client.websocket_connect("/api/ws") as ws:
        ws.send_json({"type": "auth", "token": token})
        assert ws.receive_json() == {"type": "ready", "user_id": donor.id}
        assert hub.connection_count >= 1
        ws.send_json({"type": "ping"})
        assert ws.receive_json() == {"type": "pong"}


def test_websocket_rejects_bad_token(client):
    with client.websocket_connect("/api/ws") as ws:
        ws.send_json({"type": "auth", "token": "nope"})
        assert ws.receive_json() == {"type": "error", "code": "invalid_token"}
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
        assert exc.value.code == 4001


def test_websocket_rejects_foreign_origin(client):
    with pytest.raises(WebSocketDisconnect) as exc:
        with client.websocket_connect("/api/ws", headers={"origin": "https://evil.example"}) as ws:
            ws.receive_json()
    assert exc.value.code == 4003
