"""Phase 10: admin analytics."""
PASS = {"passed": True, "packaging_intact": True, "appearance_ok": True, "temperature_c": 4.0, "notes": ""}
FAIL = {"passed": False, "packaging_intact": False, "appearance_ok": True, "temperature_c": None, "notes": "Torn"}


def test_analytics_counts_outcomes_timing_and_impact(client, factory, admin, donor, ngo_user, create_donation):
    h = factory.headers(ngo_user)
    ok = create_donation(pickup_area="Downtown")
    bad = create_donation(pickup_area="Harbour")
    create_donation(pickup_area="Downtown", category="Bakery & Pastry", food_name="Bread", unit="kg", quantity=10,
                    temperature_requirement="ambient", storage_information="Dry, boxed")
    for d in (ok, bad):
        client.post(f"/api/donations/{d['id']}/accept", json={}, headers=h)
    client.post(f"/api/donations/{ok['id']}/pickup", json=PASS, headers=h)
    client.post(f"/api/donations/{ok['id']}/deliver", json={"recipients_served": 25}, headers=h)
    client.post(f"/api/donations/{bad['id']}/pickup", json=FAIL, headers=h)

    assert client.get("/api/admin/analytics", headers=factory.headers(donor)).status_code == 403
    r = client.get("/api/admin/analytics?days=7", headers=factory.headers(admin)).json()
    t = r["totals"]
    assert (t["posted"], t["delivered"], t["rejected"], t["open"]) == (3, 1, 1, 1)
    assert t["success_rate"] == 0.5  # delivered / (delivered + expired + rejected)
    assert r["timing"]["samples"] == {"accepted": 2, "delivered": 1}
    imp = r["impact"]
    assert imp["delivered"]["rescues"] == 1 and imp["delivered"]["meals"] > 0
    assert imp["reported_recipients"] == {**imp["reported_recipients"], "people": 25, "deliveries_reporting": 1}
    assert imp["pipeline_estimate"]["meals"] > 0
    areas = {a["name"]: a for a in r["by_area"]}
    assert areas["Downtown"]["posted"] == 2 and areas["Downtown"]["delivered"] == 1 and areas["Harbour"]["failed"] == 1
    assert len(r["daily"]) == 7 and sum(d["posted"] for d in r["daily"]) == 3
    assert sum(d["delivered"] for d in r["daily"]) == 1 and sum(d["failed"] for d in r["daily"]) == 1


def test_analytics_empty_window(client, factory, admin):
    r = client.get("/api/admin/analytics", headers=factory.headers(admin)).json()
    assert r["totals"]["posted"] == 0 and r["totals"]["success_rate"] is None
    assert r["timing"]["median_minutes_to_accept"] is None and len(r["daily"]) == 30
