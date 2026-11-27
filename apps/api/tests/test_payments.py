import json

from sqlalchemy import text

from app.core.config import settings
from app.core.db import engine
from app.payments.provider import MockPaymentProvider
from tests.conftest import expire, make_admin, make_client, register

provider = MockPaymentProvider(settings.mock_webhook_secret)


async def _webhook(c, payload: dict, sign: bool = True):
    body = json.dumps(payload).encode()
    headers = {"content-type": "application/json"}
    if sign:
        headers["x-signature"] = provider.sign(body)
    async with make_client() as anon:  # provider calls us without cookies / csrf
        return await anon.post("/api/payments/webhook/mock", content=body, headers=headers)


async def test_payment_flow_idempotent(buyer):
    await expire(buyer.me["id"])
    r = await buyer.post("/api/payments", json={"plan": "seller", "amount_kzt": 1})
    assert r.status_code == 200
    pid = r.json()["payment_id"]
    p = (await buyer.get(f"/api/payments/{pid}")).json()
    assert p["amount_kzt"] == 19990 and p["plan"] == "buyer" and p["status"] == "pending"
    payload = {"payment_id": p["provider_payment_id"], "status": "paid", "amount": 19990}
    # wrong signature is rejected
    bad = await _webhook(buyer, payload, sign=False)
    assert bad.status_code == 400
    body = json.dumps(payload).encode()
    async with make_client() as anon:
        r = await anon.post(
            "/api/payments/webhook/mock",
            content=body,
            headers={"x-signature": "0" * 64, "content-type": "application/json"},
        )
        assert r.status_code == 400
    assert (await buyer.get("/api/users/me")).json()["access_active"] is False
    # valid
    assert (await _webhook(buyer, payload)).status_code == 200
    me1 = (await buyer.get("/api/users/me")).json()
    assert me1["access_active"] and me1["access_until"]
    # repeated webhook does not extend twice
    assert (await _webhook(buyer, payload)).status_code == 200
    me2 = (await buyer.get("/api/users/me")).json()
    assert me2["access_until"] == me1["access_until"]
    assert me2["days_left"] == 30
    assert (await buyer.get("/api/catalog")).status_code == 200


async def test_wrong_amount_rejected(buyer):
    pid = (await buyer.post("/api/payments")).json()["payment_id"]
    p = (await buyer.get(f"/api/payments/{pid}")).json()
    r = await _webhook(buyer, {"payment_id": p["provider_payment_id"], "status": "paid", "amount": 1})
    assert r.status_code == 400
    assert (await buyer.get("/api/users/me")).json()["access_until"] is None


async def test_renewal_adds_to_existing(seller):
    for _ in range(2):
        pid = (await seller.post("/api/payments")).json()["payment_id"]
        p = (await seller.get(f"/api/payments/{pid}")).json()
        assert p["amount_kzt"] == 99990
        r = await seller.post(f"/api/payments/mock/{p['provider_payment_id']}/simulate", json={"result": "paid"})
        assert r.status_code == 200
    assert (await seller.get("/api/users/me")).json()["days_left"] == 60


async def test_mock_simulate_only_own_payment(seller, buyer):
    pid = (await seller.post("/api/payments")).json()["payment_id"]
    p = (await seller.get(f"/api/payments/{pid}")).json()
    r = await buyer.post(f"/api/payments/mock/{p['provider_payment_id']}/simulate", json={"result": "paid"})
    assert r.status_code == 404
    assert (await buyer.get(f"/api/payments/{pid}")).status_code == 404


async def test_admin_extend_block_complaints(seller, buyer):
    async with make_client() as admin:
        admin.me = await register(admin, "buyer")
        await make_admin(admin)
        r = await admin.post(f"/api/admin/users/{buyer.me['id']}/extend")
        assert r.status_code == 200 and r.json()["status"] == "active"
        async with engine.begin() as conn:
            row = (
                await conn.execute(
                    text("SELECT provider, amount_kzt FROM payments WHERE user_id = :u"), {"u": buyer.me["id"]}
                )
            ).one()
        assert tuple(row) == ("manual", 0)
        users = (await admin.get("/api/admin/users", params={"role": "buyer", "status": "active"})).json()
        assert users["total"] == 1
        assert (await admin.get("/api/admin/users", params={"q": buyer.me["phone"][-7:]})).json()["total"] == 1
        r = await admin.post(f"/api/admin/users/{buyer.me['id']}/block", json={"blocked": True})
        assert r.json()["status"] == "blocked"
        assert (await buyer.get("/api/users/me")).status_code == 401
        pays = (await admin.get("/api/admin/payments")).json()
        assert pays["total"] == 1 and pays["kpi"]["revenue"] == 0
        # complaints → hide product
        from tests.conftest import add_product

        pid = await add_product(seller)
        await admin.post(f"/api/admin/users/{buyer.me['id']}/block", json={"blocked": False})
        async with make_client() as b2:
            await register(b2, "buyer")
            await b2.post(f"/api/catalog/products/{pid}/complaints", json={"reason": "fraud"})
            cs = (await admin.get("/api/admin/complaints")).json()
            assert cs["counts"]["open"] == 1
            assert (await admin.post(f"/api/admin/complaints/{cs['items'][0]['id']}/hide")).status_code == 200
            assert (await b2.get("/api/catalog")).json()["total"] == 0
        audit = (await admin.get("/api/admin/audit")).json()
        assert {"user.extend", "user.block", "user.unblock", "product.hide"} <= {a["action"] for a in audit}
