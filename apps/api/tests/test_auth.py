from sqlalchemy import text

from app.core.db import engine
from tests.conftest import last_code, make_admin, make_client, register


async def test_register_code_trial(client):
    phone = "+77011234567"
    r = await client.post(
        "/api/auth/register",
        json={
            "role": "seller",
            "name": "ДСП-Центр",
            "city": "Алматы",
            "phone": "8 (701) 123-45-67",
            "email": "a@b.kz",
            "password": "secret123",
            "consent": True,
        },
    )
    assert r.status_code == 200 and r.json()["phone"] == phone
    # not verified yet → no access
    assert (await client.get("/api/users/me")).status_code == 401
    bad = await client.post("/api/auth/register/verify", json={"phone": phone, "code": "000000"})
    assert bad.status_code == 400
    r = await client.post("/api/auth/register/verify", json={"phone": phone, "code": last_code(phone)})
    assert r.status_code == 200
    me = r.json()
    assert me["role"] == "seller" and me["access_active"] and me["is_trial"] and me["days_left"] == 3
    assert me["price_kzt"] == 99990
    # phone is unique: second registration fails
    async with make_client() as c2:
        r = await c2.post(
            "/api/auth/register",
            json={
                "role": "buyer",
                "name": "Двойник",
                "city": "Алматы",
                "phone": phone,
                "password": "secret123",
                "consent": True,
            },
        )
        assert r.status_code == 409


async def test_consent_and_password_rules(client):
    base = {"role": "buyer", "name": "Асет", "city": "Алматы", "phone": "+77019990000", "password": "secret123"}
    assert (await client.post("/api/auth/register", json={**base, "consent": False})).status_code == 422
    assert (
        await client.post("/api/auth/register", json={**base, "consent": True, "password": "nodigitsss"})
    ).status_code == 422


async def test_role_admin_and_access_until_ignored(client):
    # test 3: role=admin is rejected, access_until is ignored at registration
    r = await client.post(
        "/api/auth/register",
        json={
            "role": "admin",
            "name": "Хакер",
            "city": "Алматы",
            "phone": "+77010000099",
            "password": "secret123",
            "consent": True,
        },
    )
    assert r.status_code == 422
    me = await register(
        client, "buyer", access_until="2099-01-01T00:00:00Z", is_blocked=False, trial_ends_at="2099-01-01T00:00:00Z"
    )
    assert me["access_until"] is None and me["role"] == "buyer" and me["days_left"] == 3
    # profile update ignores role / access_until
    r = await client.patch(
        "/api/users/me", json={"name": "Новое имя", "role": "admin", "access_until": "2099-01-01T00:00:00Z"}
    )
    assert r.status_code == 200
    assert r.json()["role"] == "buyer" and r.json()["access_until"] is None and r.json()["name"] == "Новое имя"
    assert (await client.get("/api/admin/users")).status_code == 403


async def test_admin_endpoints_forbidden_for_users(seller, buyer):
    # test 6
    for c in (seller, buyer):
        assert (await c.get("/api/admin/users")).status_code == 403
        assert (await c.get("/api/admin/payments")).status_code == 403
        assert (await c.get("/api/admin/complaints")).status_code == 403
        assert (await c.post(f"/api/admin/users/{c.me['id']}/extend")).status_code == 403
        assert (await c.post(f"/api/admin/users/{c.me['id']}/block", json={"blocked": False})).status_code == 403
    async with make_client() as anon:
        assert (await anon.get("/api/admin/users")).status_code == 401
    await make_admin(seller)
    assert (await seller.get("/api/admin/users")).status_code == 200


async def test_login_lockout(client):
    # test 9: 5 failures → 6th attempt (even with the right password) is blocked
    me = await register(client, "buyer")
    async with make_client() as c:
        for _ in range(5):
            r = await c.post("/api/auth/login", json={"login": me["phone"], "password": "wrong-pass1"})
            assert r.status_code == 401
        r = await c.post("/api/auth/login", json={"login": me["phone"], "password": "secret123"})
        assert r.status_code == 429 and r.json()["detail"]["code"] == "login_locked"
    # lock expires → login works again
    async with engine.begin() as conn:
        await conn.execute(text("UPDATE login_attempts SET locked_until = now() - interval '1 second'"))
    async with make_client() as c:
        r = await c.post("/api/auth/login", json={"login": me["phone"], "password": "secret123"})
        assert r.status_code == 200


async def test_login_email_refresh_logout(client):
    me = await register(client, "buyer", email="Login@Example.kz")
    async with make_client() as c:
        r = await c.post("/api/auth/login", json={"login": "login@example.kz", "password": "secret123"})
        assert r.status_code == 200 and r.json()["id"] == me["id"]
        old_refresh = c.cookies.get("refresh_token")
        assert (await c.post("/api/auth/refresh")).status_code == 200
        assert c.cookies.get("refresh_token") != old_refresh
        # replaying the old refresh token is detected → all sessions revoked
        async with make_client() as thief:
            thief.cookies.set("refresh_token", old_refresh)
            assert (await thief.post("/api/auth/refresh")).status_code == 401
        assert (await c.post("/api/auth/refresh")).status_code == 401


async def test_password_reset_revokes_sessions(client):
    me = await register(client, "seller")
    phone = me["phone"]
    async with make_client() as c:
        r = await c.post("/api/auth/reset/start", json={"phone": phone})
        assert r.status_code == 200
        r = await c.post("/api/auth/reset/verify", json={"phone": phone, "code": last_code(phone)})
        assert r.status_code == 200
        token = r.json()["reset_token"]
        r = await c.post("/api/auth/reset/confirm", json={"reset_token": token, "password": "newpass123"})
        assert r.status_code == 200
        # token is single-use (password hash changed)
        r = await c.post("/api/auth/reset/confirm", json={"reset_token": token, "password": "another123"})
        assert r.status_code == 400
    # old session's refresh token was revoked
    assert (await client.post("/api/auth/refresh")).status_code == 401
    async with make_client() as c:
        assert (await c.post("/api/auth/login", json={"login": phone, "password": "newpass123"})).status_code == 200


async def test_reset_unknown_phone_same_answer(client):
    r = await client.post("/api/auth/reset/start", json={"phone": "+77770000000"})
    assert r.status_code == 200


async def test_csrf_required(client):
    await client.get("/api/auth/csrf")
    r = await client.post("/api/auth/login", json={"login": "x@y.kz", "password": "a"}, headers={"x-csrf-token": "bad"})
    assert r.status_code == 403
    r = await client.post(
        "/api/auth/login", json={"login": "x@y.kz", "password": "a"}, headers={"origin": "https://evil.example"}
    )
    assert r.status_code == 403


async def test_sms_resend_cooldown(client):
    phone = "+77015550001"
    await client.post(
        "/api/auth/register",
        json={
            "role": "buyer",
            "name": "Тест",
            "city": "Алматы",
            "phone": phone,
            "password": "secret123",
            "consent": True,
        },
    )
    r = await client.post("/api/auth/sms/resend", json={"phone": phone, "purpose": "register"})
    assert r.status_code == 429 and r.json()["detail"]["code"] == "sms_too_soon"


async def test_sms_attempts_limit(client):
    phone = "+77015550002"
    await client.post(
        "/api/auth/register",
        json={
            "role": "buyer",
            "name": "Тест",
            "city": "Алматы",
            "phone": phone,
            "password": "secret123",
            "consent": True,
        },
    )
    for _ in range(5):
        assert (
            await client.post("/api/auth/register/verify", json={"phone": phone, "code": "111111"})
        ).status_code == 400
    r = await client.post("/api/auth/register/verify", json={"phone": phone, "code": last_code(phone)})
    assert r.status_code == 429


async def test_demo_sms_code(client, monkeypatch):
    from app.core.config import settings

    monkeypatch.setattr(settings, "demo_sms_code", "111111")
    assert (await client.get("/api/config")).json()["demo_sms_code"] == "111111"
    r = await client.post(
        "/api/auth/register",
        json={
            "role": "buyer",
            "name": "Demo",
            "city": "Алматы",
            "phone": "+77011112233",
            "password": "secret123",
            "consent": True,
            "locale": "ru",
        },
    )
    assert r.status_code == 200, r.text
    r = await client.post("/api/auth/register/verify", json={"phone": "+77011112233", "code": "111111"})
    assert r.status_code == 200, r.text
