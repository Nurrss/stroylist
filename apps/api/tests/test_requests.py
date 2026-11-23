import io

from openpyxl import load_workbook
from sqlalchemy import text

from app.core.db import engine
from tests.conftest import add_product


def _cells(content: bytes) -> str:
    return str([[c.value for c in row] for ws in load_workbook(io.BytesIO(content)) for row in ws.iter_rows()])


async def _setup(seller, seller2, buyer):
    a1 = await add_product(seller)
    a2 = await add_product(seller, material="ЛДСП Eichesil", width_mm="638", length_mm="638", qty="17")
    b1 = await add_product(seller2, material="ЛДСП Cherry", width_mm="2750", length_mm="1830", qty="9")
    for pid, q in ((a1, 6), (a2, 4), (b1, 2)):
        r = await buyer.put(f"/api/buyer/cart/{pid}", json={"qty": q})
        assert r.status_code == 200
    return a1, a2, b1


async def test_cart_and_submit_multi_seller(seller, seller2, buyer):
    a1, a2, b1 = await _setup(seller, seller2, buyer)
    cart = (await buyer.get("/api/buyer/cart")).json()
    assert cart["count"] == 3 and cart["sellers"] == 2
    assert cart["total_qty"] == 6 + 4 + 2
    # qty is clamped to stock
    cart = (await buyer.put(f"/api/buyer/cart/{b1}", json={"qty": 100})).json()
    line = next(ln for g in cart["groups"] for ln in g["lines"] if ln["product_id"] == b1)
    assert line["qty"] == 9
    await buyer.put(f"/api/buyer/cart/{b1}", json={"qty": 2})
    r = await buyer.post("/api/buyer/cart/submit", json={"comment": "Заберу в субботу"})
    assert r.status_code == 200, r.text
    reqs = r.json()["requests"]
    assert len(reqs) == 2
    assert sorted(x["total_qty"] for x in reqs) == [2, 10]
    assert all(x["status"] == "new" and x["comment"] == "Заберу в субботу" for x in reqs)
    assert reqs[0]["number"] >= 1001
    assert (await buyer.get("/api/buyer/cart")).json()["count"] == 0
    mine = (await buyer.get("/api/buyer/requests")).json()
    assert len(mine["items"]) == 2 and mine["counts"]["new"] == 2
    # buyer never sees the seller's phone / WhatsApp; the seller does see the buyer's
    assert all(x["counterpart"]["phone"] is None and x["counterpart"]["whatsapp"] is None for x in mine["items"])
    d = (await buyer.get(f"/api/buyer/requests/{mine['items'][0]['id']}")).json()
    assert d["counterpart"]["phone"] is None
    inc = (await seller.get("/api/seller/requests")).json()
    assert len(inc["items"]) == 1 and inc["items"][0]["counterpart"]["phone"] == buyer.me["phone"]
    me = (await seller.get("/api/users/me")).json()
    assert me["new_requests"] == 1
    # stock is not decremented
    assert next(p for p in (await seller.get("/api/seller/products")).json() if p["id"] == a1)["qty"] == 12
    # snapshot survives product deletion
    await seller.delete(f"/api/seller/products/{a1}")
    d = (await buyer.get(f"/api/buyer/requests/{inc['items'][0]['id']}")).json()
    assert d["items_count"] == 2 and d["items"][0]["product_id"] is None or d["items"][1]["product_id"] is None


async def test_submit_rechecks_stock(seller, seller2, buyer):
    a1, _, _ = await _setup(seller, seller2, buyer)
    async with engine.begin() as conn:
        await conn.execute(text("UPDATE products SET qty = 2 WHERE id = :id"), {"id": a1})
    r = await buyer.post("/api/buyer/cart/submit", json={})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "cart_invalid"
    assert (await buyer.get("/api/buyer/cart")).json()["count"] == 3  # nothing was created, draft kept
    assert (await buyer.get("/api/buyer/requests")).json()["items"] == []


async def test_status_transitions_and_audit(seller, seller2, buyer):
    await _setup(seller, seller2, buyer)
    await buyer.post("/api/buyer/cart/submit", json={})
    rid = (await seller.get("/api/seller/requests")).json()["items"][0]["id"]
    assert (await seller.patch(f"/api/seller/requests/{rid}/status", json={"status": "done"})).status_code == 409
    assert (await seller.patch(f"/api/seller/requests/{rid}/status", json={"status": "in_progress"})).status_code == 200
    assert (await seller.patch(f"/api/seller/requests/{rid}/status", json={"status": "done"})).status_code == 200
    assert (await seller.patch(f"/api/seller/requests/{rid}/status", json={"status": "in_progress"})).status_code == 200
    r = await buyer.get(f"/api/buyer/requests/{rid}")
    assert r.json()["status"] == "in_progress"
    async with engine.begin() as conn:
        n = await conn.scalar(text("SELECT count(*) FROM audit_log WHERE action = 'request.status'"))
    assert n == 3
    assert (await seller.get("/api/seller/requests", params={"status": "in_progress"})).json()["counts"][
        "in_progress"
    ] == 1


async def test_foreign_request_forbidden(seller, seller2, buyer):
    # test 5
    await _setup(seller, seller2, buyer)
    await buyer.post("/api/buyer/cart/submit", json={})
    rid_a = (await seller.get("/api/seller/requests")).json()["items"][0]["id"]
    assert (
        await seller2.patch(f"/api/seller/requests/{rid_a}/status", json={"status": "in_progress"})
    ).status_code == 404
    assert (await seller2.get(f"/api/seller/requests/{rid_a}")).status_code == 404
    assert (await seller2.get(f"/api/seller/requests/{rid_a}/export.xlsx")).status_code == 404
    assert (
        await buyer.patch(f"/api/seller/requests/{rid_a}/status", json={"status": "in_progress"})
    ).status_code == 403
    from tests.conftest import make_client, register

    async with make_client() as other_buyer:
        await register(other_buyer, "buyer")
        assert (await other_buyer.get(f"/api/buyer/requests/{rid_a}/export.xlsx")).status_code == 404
        assert (await other_buyer.get(f"/api/buyer/requests/{rid_a}")).status_code == 404


async def test_excel_exports(seller, seller2, buyer):
    await _setup(seller, seller2, buyer)
    r = await buyer.get("/api/buyer/cart/export.xlsx")
    assert r.status_code == 200
    load_workbook(io.BytesIO(r.content))
    await buyer.post("/api/buyer/cart/submit", json={"comment": "Срочно"})
    req = (await seller.get("/api/seller/requests")).json()["items"][0]
    r = await seller.get(f"/api/seller/requests/{req['id']}/export.xlsx")
    assert r.status_code == 200
    assert f"zayavka-{req['number']}-" in r.headers["content-disposition"]
    ws = load_workbook(io.BytesIO(r.content)).active
    values = [[c.value for c in row] for row in ws.iter_rows()]
    total_row = next(v for v in values if v[0] == "Итого")
    assert total_row[3] == req["total_qty"] == 6 + 4
    assert isinstance(total_row[3], int)
    header_idx = next(i for i, v in enumerate(values) if v[0] == "Материал")
    first = values[header_idx + 1]
    assert first[1] == 400 and first[3] == 6
    assert ws.cell(row=header_idx + 1, column=1).font.bold
    r = await buyer.get(f"/api/buyer/requests/{req['id']}/export.xlsx")
    assert r.status_code == 200
    assert seller.me["phone"] not in _cells(r.content)
    r = await buyer.get("/api/buyer/cart/export.xlsx")
    assert seller.me["phone"] not in _cells(r.content)
    r = await buyer.get("/api/buyer/requests/export.xlsx")
    wb = load_workbook(io.BytesIO(r.content))
    assert wb.worksheets[0].max_row == 4  # header + 2 requests + total
    r = await seller.get("/api/seller/requests/export.xlsx", params={"status": "done"})
    assert load_workbook(io.BytesIO(r.content)).worksheets[0].max_row == 2


async def test_edges_flow(seller, seller2, buyer):
    a1, a2, _ = await _setup(seller, seller2, buyer)
    # set edges on a draft line; a later qty-only update keeps them
    r = await buyer.put(f"/api/buyer/cart/{a1}", json={"qty": 6, "edge_l1": True, "edge_w2": True})
    assert r.status_code == 200
    r = await buyer.put(f"/api/buyer/cart/{a1}", json={"qty": 5})
    line = next(ln for g in r.json()["groups"] for ln in g["lines"] if ln["product_id"] == a1)
    assert (line["edge_l1"], line["edge_l2"], line["edge_w1"], line["edge_w2"]) == (True, False, False, True)

    await buyer.post("/api/buyer/cart/submit", json={})
    req = next(x for x in (await seller.get("/api/seller/requests")).json()["items"] if x["items_count"] == 2)
    d = (await seller.get(f"/api/seller/requests/{req['id']}")).json()
    item = next(i for i in d["items"] if i["product_id"] == a1)
    assert item["edge_l1"] and item["edge_w2"] and not item["edge_l2"] and not item["edge_w1"]

    # buyer Excel: no thickness / price / city, edge columns present
    r = await buyer.get(f"/api/buyer/requests/{req['id']}/export.xlsx")
    values = [[c.value for c in row] for row in load_workbook(io.BytesIO(r.content)).active.iter_rows()]
    header = next(v for v in values if v[0] == "Материал")
    assert header[:8] == ["Материал", "Ширина, мм", "Длина, мм", "Кол-во, шт", "L1", "L2", "W1", "W2"]
    first = values[values.index(header) + 1]
    assert first[3] == 5 and first[4:8] == ["Да", None, None, "Да"]
    assert not any("Цена" in str(c) or "Толщина" in str(c) for row in values for c in row if c)

    # seller Excel: same layout, no thickness / price / city either
    r = await seller.get(f"/api/seller/requests/{req['id']}/export.xlsx")
    values = [[c.value for c in row] for row in load_workbook(io.BytesIO(r.content)).active.iter_rows()]
    header = next(v for v in values if v[0] == "Материал")
    assert header[:8] == ["Материал", "Ширина, мм", "Длина, мм", "Кол-во, шт", "L1", "L2", "W1", "W2"]
    assert not any("Цена" in str(c) or "Толщина" in str(c) for row in values for c in row if c)


async def test_buyer_list_excel_has_no_seller_phone(seller, seller2, buyer):
    await _setup(seller, seller2, buyer)
    await buyer.post("/api/buyer/cart/submit", json={})
    r = await buyer.get("/api/buyer/requests/export.xlsx")
    cells = _cells(r.content)
    assert seller.me["phone"] not in cells and seller2.me["phone"] not in cells and "Телефон" not in cells
    # the seller's list still has the buyer's phone
    r = await seller.get("/api/seller/requests/export.xlsx")
    assert buyer.me["phone"] in _cells(r.content)


async def test_request_list_excel_has_product_names(seller, seller2, buyer):
    await _setup(seller, seller2, buyer)
    await buyer.post("/api/buyer/cart/submit", json={})
    r = await buyer.get("/api/buyer/requests/export.xlsx")
    ws = load_workbook(io.BytesIO(r.content)).worksheets[0]
    rows = [[c.value for c in row] for row in ws.iter_rows()]
    col = rows[0].index("Наименование товаров")
    names = "\n".join(str(v[col]) for v in rows[1:-1])
    assert "ЛДСП Bkwalnut 400×751" in names and "шт" not in names and "ЛДСП Cherry" in names
    # totals still land under the right columns
    assert rows[-1][rows[0].index("Товаров")] == 3 and rows[-1][rows[0].index("Кол-во, шт")] == 12
