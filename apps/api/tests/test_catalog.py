from sqlalchemy import text

from app.core.db import engine
from tests.conftest import add_product, expire


async def test_catalog_filters_and_facets(seller, seller2, buyer):
    await add_product(seller)
    await add_product(seller, material="МДФ", width_mm="2070", length_mm="2800", price_kzt="14500")
    await add_product(seller2, city="Астана", material="Фанера ФК", width_mm="1525", length_mm="1525")
    r = await buyer.get("/api/catalog")
    assert r.status_code == 200
    data = r.json()
    assert data["total"] == 3
    assert {c["value"]: c["count"] for c in data["cities"]} == {"Алматы": 2, "Астана": 1}
    item = data["items"][0]
    assert "phone" not in item["seller"] and "email" not in str(item)
    r = await buyer.get("/api/catalog", params={"city": "Астана"})
    assert r.json()["total"] == 1
    assert {c["value"]: c["count"] for c in r.json()["cities"]} == {"Алматы": 2, "Астана": 1}
    r = await buyer.get("/api/catalog", params={"w_min": 1000, "l_max": 2000})
    assert [i["material"] for i in r.json()["items"]] == ["Фанера ФК"]
    r = await buyer.get("/api/catalog", params={"sort": "cheap"})
    assert r.json()["items"][0]["price_kzt"] == 1200
    r = await buyer.get("/api/catalog", params={"mat": "мдф"})
    assert r.json()["total"] == 1
    r = await buyer.get("/api/catalog", params={"mat": ["МДФ", "Фанера"]})
    assert r.json()["total"] == 2
    assert {m["value"] for m in r.json()["materials"]} == {"ЛДСП", "МДФ", "Фанера"}
    r = await buyer.get("/api/catalog", params={"q": "ЛДСП 16"})
    assert r.json()["total"] == 1
    r = await buyer.get("/api/catalog", params={"mat": "%"})
    assert r.json()["total"] == 0


async def test_expired_seller_hidden_and_hidden_products(seller, seller2, buyer):
    await add_product(seller)
    pid = await add_product(seller2)
    await expire(seller.me["id"])
    assert (await buyer.get("/api/catalog")).json()["total"] == 1
    async with engine.begin() as conn:
        await conn.execute(text("UPDATE products SET is_hidden = true WHERE id = :id"), {"id": pid})
    assert (await buyer.get("/api/catalog")).json()["total"] == 0
    # expired seller still keeps the table but can't use it until paying
    assert (await seller.get("/api/seller/products")).status_code == 403
    assert (await seller.get("/api/users/me")).json()["access_active"] is False


async def test_phone_reveal_and_limit(seller, buyer):
    pid = await add_product(seller)
    r = await buyer.post(f"/api/catalog/products/{pid}/phone")
    assert r.status_code == 200
    assert r.json()["phone"] == seller.me["phone"]
    assert r.json()["whatsapp"] == "https://wa.me/" + seller.me["phone"][1:]
    # same seller again doesn't spend the limit
    assert (await buyer.post(f"/api/catalog/products/{pid}/phone")).json()["remaining"] == 49
    async with engine.begin() as conn:
        await conn.execute(
            text(
                "INSERT INTO phone_reveals (user_id, product_id, created_at) "
                "SELECT :u, :p, now() FROM generate_series(1, 49)"
            ),
            {"u": buyer.me["id"], "p": pid},
        )
    pid2 = await add_product(seller)  # same seller → still allowed
    assert (await buyer.post(f"/api/catalog/products/{pid2}/phone")).status_code == 200
    async with engine.begin() as conn:
        await conn.execute(text("UPDATE users SET phone = '+77019999999' WHERE id = :id"), {"id": seller.me["id"]})
        await conn.execute(text("DELETE FROM phone_reveals WHERE id IN (SELECT id FROM phone_reveals LIMIT 1)"))
        await conn.execute(
            text("INSERT INTO phone_reveals (user_id, product_id, created_at) VALUES (:u, :p, now())"),
            {"u": buyer.me["id"], "p": pid},
        )
    from tests.conftest import make_client, register

    async with make_client() as s3:
        s3.me = await register(s3, "seller")
        pid3 = await add_product(s3)
    r = await buyer.post(f"/api/catalog/products/{pid3}/phone")
    assert r.status_code == 429 and r.json()["detail"]["code"] == "phone_limit"


async def test_complaint(seller, buyer):
    pid = await add_product(seller)
    r = await buyer.post(f"/api/catalog/products/{pid}/complaints", json={"reason": "wrong_price", "text": "<b>x</b>"})
    assert r.status_code == 201
    assert (await buyer.post(f"/api/catalog/products/{pid}/complaints", json={"reason": "bad"})).status_code == 422


async def test_access_after_trial_denied(seller, buyer):
    # test 4
    pid = await add_product(seller)
    await buyer.put(f"/api/buyer/cart/{pid}", json={"qty": 1})
    await expire(buyer.me["id"])
    assert (await buyer.get("/api/catalog")).status_code == 403
    assert (await buyer.get("/api/catalog")).json()["detail"]["code"] == "access_expired"
    assert (await buyer.post(f"/api/catalog/products/{pid}/phone")).status_code == 403
    assert (await buyer.get("/api/buyer/cart")).status_code == 403
    assert (await buyer.post("/api/buyer/cart/submit", json={})).status_code == 403
    assert (await buyer.get("/api/buyer/requests")).status_code == 403
    # can still log in and see own profile (→ /subscribe screen)
    assert (await buyer.get("/api/users/me")).status_code == 200
    # seller after trial
    await expire(seller.me["id"])
    assert (await seller.get("/api/seller/requests")).status_code == 403
