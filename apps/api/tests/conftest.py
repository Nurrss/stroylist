import os
import re

os.environ.setdefault("TEST_DATABASE_URL", "postgresql+asyncpg://postgres@localhost:5433/stroylist_test")
os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]
os.environ["ENV"] = "test"
os.environ["COOKIE_SECURE"] = "false"
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["ALLOWED_ORIGINS"] = '["http://test"]'

import httpx  # noqa: E402
import pytest  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app import models  # noqa: E402,F401
from app.core.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.sms.provider import ConsoleSmsProvider  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
async def schema():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.execute(text("DROP SEQUENCE IF EXISTS request_number_seq"))
        await conn.execute(text("CREATE SEQUENCE request_number_seq START WITH 1001"))
        await conn.run_sync(Base.metadata.create_all)
    yield
    await engine.dispose()


@pytest.fixture(autouse=True)
async def clean():
    async with engine.begin() as conn:
        tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
        await conn.execute(text(f"TRUNCATE {tables} CASCADE"))
    ConsoleSmsProvider.sent.clear()
    yield


class Client(httpx.AsyncClient):
    """Adds the CSRF double-submit header the web app sends."""

    async def request(self, method, url, **kw):
        if method.upper() not in ("GET", "HEAD", "OPTIONS"):
            if "csrf_token" not in self.cookies:
                await super().request("GET", "/api/auth/csrf")
            headers = dict(kw.pop("headers", None) or {})
            headers.setdefault("x-csrf-token", self.cookies.get("csrf_token", ""))
            kw["headers"] = headers
        return await super().request(method, url, **kw)


def make_client() -> Client:
    return Client(transport=httpx.ASGITransport(app=app), base_url="http://test")


@pytest.fixture
async def client():
    async with make_client() as c:
        yield c


def last_code(phone: str) -> str:
    for p, txt in reversed(ConsoleSmsProvider.sent):
        if p == phone:
            return re.search(r"\b(\d{6})\b", txt).group(1)
    raise AssertionError("no sms")


_n = [0]


async def register(c: Client, role: str = "buyer", **over) -> dict:
    _n[0] += 1
    phone = over.pop("phone", f"+7701{_n[0]:07d}")
    body = {
        "role": role,
        "name": over.pop("name", f"{role}-{_n[0]}"),
        "city": over.pop("city", "Алматы"),
        "phone": phone,
        "email": over.pop("email", f"u{_n[0]}@example.kz"),
        "password": "secret123",
        "consent": True,
        "locale": "ru",
        **over,
    }
    r = await c.post("/api/auth/register", json=body)
    assert r.status_code == 200, r.text
    r = await c.post("/api/auth/register/verify", json={"phone": phone, "code": last_code(phone)})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture
async def seller():
    async with make_client() as c:
        c.me = await register(c, "seller")
        yield c


@pytest.fixture
async def seller2():
    async with make_client() as c:
        c.me = await register(c, "seller")
        yield c


@pytest.fixture
async def buyer():
    async with make_client() as c:
        c.me = await register(c, "buyer")
        yield c


PRODUCT = {
    "material": "ЛДСП Bkwalnut",
    "width_mm": "400",
    "length_mm": "751",
    "thickness_mm": "16",
    "qty": "12",
    "price_kzt": "1200",
    "city": "Алматы",
    "note": "",
}


async def add_product(c: Client, **over) -> str:
    r = await c.patch("/api/seller/products/bulk", json={"upsert": [{"tmp_id": "t1", **PRODUCT, **over}]})
    assert r.status_code == 200, r.text
    assert not r.json()["errors"], r.json()
    return r.json()["saved"][0]["id"]


async def expire(user_id: str):
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET trial_ends_at = now() - interval '1 minute', access_until = NULL WHERE id = :id"),
            {"id": user_id},
        )


async def make_admin(c: Client) -> None:
    async with engine.begin() as conn:
        await conn.execute(text("UPDATE users SET role='admin' WHERE id = :id"), {"id": c.me["id"]})
