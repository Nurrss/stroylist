"""Мебельщик's own cutting list: save → choose city and ЛДСП центр → send → the centre gets it in Excel."""

import io

from openpyxl import load_workbook

from tests.conftest import expire

LINES = [
    {"length_mm": "2500", "width_mm": "600", "qty": 12, "edge_l1": True, "edge_w1": True},
    {"length_mm": "720", "width_mm": "560", "qty": 4},
]


async def test_save_choose_center_and_send(seller, seller2, buyer):
    assert (await buyer.get("/api/buyer/order")).json() == {"lines": [], "comment": "", "updated_at": None}
    r = await buyer.put("/api/buyer/order", json={"lines": LINES, "comment": "ЛДСП белый 16 мм"})
    assert r.status_code == 200, r.text
    d = (await buyer.get("/api/buyer/order")).json()
    assert len(d["lines"]) == 2 and d["comment"] == "ЛДСП белый 16 мм"
    assert d["lines"][0]["edge_l1"] and d["lines"][0]["edge_w1"] and not d["lines"][0]["edge_l2"]

    centers = (await buyer.get("/api/buyer/centers")).json()
    ids = {c["id"] for c in centers}
    assert seller.me["id"] in ids and seller2.me["id"] in ids
    assert all(set(c) == {"id", "name", "city"} for c in centers)  # no contacts leak

    r = await buyer.post("/api/buyer/order/submit", json={"seller_id": seller.me["id"]})
    assert r.status_code == 200, r.text
    req = r.json()
    assert req["status"] == "new" and req["items_count"] == 2 and req["total_qty"] == 16
    assert req["comment"] == "ЛДСП белый 16 мм"
    # the draft is cleared
    assert (await buyer.get("/api/buyer/order")).json()["lines"] == []
    # only the chosen centre gets it
    assert len((await seller.get("/api/seller/requests")).json()["items"]) == 1
    assert (await seller2.get("/api/seller/requests")).json()["items"] == []

    # the centre downloads it as Excel: Длина, Ширина, Кол-во, L1, L2, W1, W2
    r = await seller.get(f"/api/seller/requests/{req['id']}/export.xlsx")
    assert r.status_code == 200
    values = [[c.value for c in row] for row in load_workbook(io.BytesIO(r.content)).active.iter_rows()]
    header = next(v for v in values if v[0] == "Длина, мм")
    assert header[:7] == ["Длина, мм", "Ширина, мм", "Кол-во, шт", "L1", "L2", "W1", "W2"]
    first = values[values.index(header) + 1]
    assert first[:7] == [2500, 600, 12, "Да", None, "Да", None]
    total = next(v for v in values if v[0] == "Итого")
    assert total[2] == 16
    # and the list export works with these rows too
    assert (await seller.get("/api/seller/requests/export.xlsx")).status_code == 200


async def test_submit_checks(seller, buyer):
    sid = seller.me["id"]
    r = await buyer.post("/api/buyer/order/submit", json={"seller_id": sid})
    assert r.status_code == 400 and r.json()["detail"]["code"] == "order_empty"
    await buyer.put("/api/buyer/order", json={"lines": LINES})
    # a buyer id is not a centre
    r = await buyer.post("/api/buyer/order/submit", json={"seller_id": buyer.me["id"]})
    assert r.status_code == 404
    # an expired centre is hidden and cannot receive orders
    await expire(sid)
    assert sid not in {c["id"] for c in (await buyer.get("/api/buyer/centers")).json()}
    assert (await buyer.post("/api/buyer/order/submit", json={"seller_id": sid})).status_code == 404


async def test_validation_and_roles(seller, buyer):
    bad = [{"length_mm": "0", "width_mm": "600", "qty": 1}]
    assert (await buyer.put("/api/buyer/order", json={"lines": bad})).status_code == 422
    bad = [{"length_mm": "2500", "width_mm": "10001", "qty": 1}]
    assert (await buyer.put("/api/buyer/order", json={"lines": bad})).status_code == 422
    bad = [{"length_mm": "2500", "width_mm": "600", "qty": 0}]
    assert (await buyer.put("/api/buyer/order", json={"lines": bad})).status_code == 422
    # sellers don't have a cutting list
    assert (await seller.get("/api/buyer/order")).status_code == 403
    assert (await seller.put("/api/buyer/order", json={"lines": LINES})).status_code == 403
    # expired buyer cannot send
    await buyer.put("/api/buyer/order", json={"lines": LINES})
    await expire(buyer.me["id"])
    r = await buyer.post("/api/buyer/order/submit", json={"seller_id": seller.me["id"]})
    assert r.status_code == 403


async def test_saw_file_for_giblab_bazis(seller, seller2, buyer):
    await buyer.put("/api/buyer/order", json={"lines": LINES})
    req = (await buyer.post("/api/buyer/order/submit", json={"seller_id": seller.me["id"]})).json()

    # .xlsx in GibLab's example layout: sheet «detali», headers in row 1, parts from row 2,
    # edge cells hold the band NAME (empty = no edge), never 1/0
    r = await seller.get(f"/api/seller/requests/{req['id']}/saw.xlsx")
    assert r.status_code == 200
    assert f"giblab-{req['number']}-" in r.headers["content-disposition"]
    wb = load_workbook(io.BytesIO(r.content))
    assert wb.sheetnames == ["detali"]
    rows = [[c.value for c in row] for row in wb.active.iter_rows()]
    n = f"Заказ № {req['number']}"
    assert rows == [
        ["Материал", "Длина", "Ширина", "Количество", "Текстура", "Наименование", "ОВ", "ОН", "ОЛ", "ОП", "Описание"],
        [None, 2500, 600, 12, None, "Деталь 1", "Кромка", None, "Кромка", None, n],
        [None, 720, 560, 4, None, "Деталь 2", None, None, None, None, n],
    ]

    # .xls (Excel 97-2003) for programs that can't read .xlsx: an OLE2 file, same name pattern
    r = await seller.get(f"/api/seller/requests/{req['id']}/saw.xls")
    assert r.status_code == 200
    assert r.content[:8] == bytes.fromhex("D0CF11E0A1B11AE1")
    assert f"giblab-{req['number']}-" in r.headers["content-disposition"]

    r = await seller.get(f"/api/seller/requests/{req['id']}/saw.csv")
    assert r.status_code == 200
    lines = r.content.decode("cp1251").splitlines()
    assert lines[0] == "Материал;Длина;Ширина;Количество;Текстура;Наименование;ОВ;ОН;ОЛ;ОП;Описание"
    assert lines[1] == f";2500;600;12;;Деталь 1;Кромка;;Кромка;;{n}"

    # only the centre the order was sent to; the buyer has no such endpoint
    assert (await seller2.get(f"/api/seller/requests/{req['id']}/saw.xlsx")).status_code == 404
    assert (await buyer.get(f"/api/seller/requests/{req['id']}/saw.xlsx")).status_code == 403
    assert (await seller.get(f"/api/seller/requests/{req['id']}/saw.exe")).status_code == 422


async def test_order_draft_export_and_text_is_not_a_formula(seller, buyer):
    text = "=HYPERLINK(1)\x0b"
    await buyer.put("/api/buyer/order", json={"lines": LINES, "comment": text})
    r = await buyer.get("/api/buyer/order/export.xlsx")
    assert r.status_code == 200
    assert (await seller.get("/api/buyer/order/export.xlsx")).status_code == 403
    rows = [[c.value for c in row] for row in load_workbook(io.BytesIO(r.content)).active.iter_rows()]
    assert [2500, 600, 12, "Да", None, "Да", None] in rows
    req = (await buyer.post("/api/buyer/order/submit", json={"seller_id": seller.me["id"]})).json()
    files = [r]
    for who, role in ((buyer, "buyer"), (seller, "seller")):
        files.append(await who.get(f"/api/{role}/requests/export.xlsx"))
        files.append(await who.get(f"/api/{role}/requests/{req['id']}/export.xlsx"))
    for f in files:
        assert f.status_code == 200
        cells = [c for ws in load_workbook(io.BytesIO(f.content)) for row in ws.iter_rows() for c in row]
        assert "=HYPERLINK(1)" in [c.value for c in cells]
        assert all(c.data_type != "f" for c in cells)
