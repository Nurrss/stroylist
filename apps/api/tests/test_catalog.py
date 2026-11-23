from sqlalchemy import text

from app.core.db import engine
from tests.conftest import add_product, expire


async def test_catalog_filters_and_facets(seller, seller2, buyer):
    await add_product(seller)
    await add_product(seller, material="МДФ", width_mm="2070", length_mm="2800", qty="30")
    await add_product(seller2, material="Фанера ФК", width_mm="1525", length_mm="1525")
    r = await buyer.get("/api/catalog")
    assert r.status_code == 200
    data = r.json()
    assert data["total"] == 3
    item = data["items"][0]
    assert "phone" not in item["seller"] and "email" not in str(item)
    # thickness, price and city are no longer part of the catalog
    assert not {"thickness_mm", "price_kzt", "city"} & item.keys() and "cities" not in data
    r = await buyer.get("/api/catalog", params={"w_min": 1000, "l_max": 2000})
    assert [i["material"] for i in r.json()["items"]] == ["Фанера ФК"]
    r = await buyer.get("/api/catalog", params={"sort": "qty"})
    assert r.json()["items"][0]["qty"] == 30
    r = await buyer.get("/api/catalog", params={"mat": "мдф"})
    assert r.json()["total"] == 1
    r = await buyer.get("/api/catalog", params={"mat": ["МДФ", "Фанера"]})
    assert r.json()["total"] == 2
    assert {m["value"] for m in r.json()["materials"]} == {"ЛДСП", "МДФ", "Фанера"}
    r = await buyer.get("/api/catalog", params={"q": "ЛДСП Bkwalnut"})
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


async def test_no_seller_contacts_for_buyer(seller, buyer):
    pid = await add_product(seller)
    # the "show phone" endpoint is gone; catalog items carry no phone either
    assert (await buyer.post(f"/api/catalog/products/{pid}/phone")).status_code in (404, 405)
    assert seller.me["phone"] not in (await buyer.get("/api/catalog")).text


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
    assert (await buyer.get("/api/buyer/cart")).status_code == 403
    assert (await buyer.post("/api/buyer/cart/submit", json={})).status_code == 403
    assert (await buyer.get("/api/buyer/requests")).status_code == 403
    # can still log in and see own profile (→ /subscribe screen)
    assert (await buyer.get("/api/users/me")).status_code == 200
    # seller after trial
    await expire(seller.me["id"])
    assert (await seller.get("/api/seller/requests")).status_code == 403
