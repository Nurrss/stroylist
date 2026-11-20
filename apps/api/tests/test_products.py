import io

from openpyxl import Workbook, load_workbook

from tests.conftest import PRODUCT, add_product


async def test_bulk_create_update_delete(seller):
    r = await seller.patch(
        "/api/seller/products/bulk",
        json={
            "upsert": [
                {"tmp_id": "a", **PRODUCT},
                {"tmp_id": "b", **PRODUCT, "width_mm": "10001"},  # invalid → skipped
                {"tmp_id": "c", **PRODUCT, "material": "МДФ", "width_mm": "12,5"},
            ]
        },
    )
    assert r.status_code == 200
    data = r.json()
    assert {s["tmp_id"] for s in data["saved"]} == {"a", "c"}
    assert data["errors"][0]["tmp_id"] == "b" and data["errors"][0]["errors"] == {"width_mm": "out_of_range"}
    pid = data["saved"][0]["id"]
    r = await seller.patch("/api/seller/products/bulk", json={"upsert": [{"id": pid, "qty": "5", "length_mm": "-1"}]})
    assert r.json()["errors"][0]["errors"] == {"length_mm": "out_of_range"}
    items = (await seller.get("/api/seller/products")).json()
    assert len(items) == 2 and items[0]["qty"] == 5 and items[0]["length_mm"] == "751.0"
    assert items[1]["width_mm"] == "12.5"
    assert not {"thickness_mm", "price_kzt", "city"} & items[0].keys()
    r = await seller.patch("/api/seller/products/bulk", json={"delete": [pid]})
    assert r.status_code == 200 and len((await seller.get("/api/seller/products")).json()) == 1
    assert len((await seller.get("/api/seller/products", params={"q": "мдф"})).json()) == 1


async def test_buyer_cannot_modify_products(seller, buyer):
    # test 1
    pid = await add_product(seller)
    assert (await buyer.patch(f"/api/seller/products/{pid}", json={"qty": "1"})).status_code == 403
    assert (await buyer.delete(f"/api/seller/products/{pid}")).status_code == 403
    assert (await buyer.patch("/api/seller/products/bulk", json={"delete": [pid]})).status_code == 403
    assert (
        await buyer.patch("/api/seller/products/bulk", json={"upsert": [{"id": pid, "qty": "1"}]})
    ).status_code == 403
    assert (await buyer.get("/api/seller/products")).status_code == 403


async def test_seller_cannot_modify_foreign_product(seller, seller2):
    # test 2
    pid = await add_product(seller)
    assert (await seller2.patch(f"/api/seller/products/{pid}", json={"qty": "1"})).status_code == 404
    assert (await seller2.delete(f"/api/seller/products/{pid}")).status_code == 404
    assert (
        await seller2.patch("/api/seller/products/bulk", json={"upsert": [{"id": pid, "qty": "1"}]})
    ).status_code == 404
    assert (await seller2.patch("/api/seller/products/bulk", json={"delete": [pid]})).status_code == 404
    # seller_id in payload is ignored
    r = await seller2.patch(
        "/api/seller/products/bulk", json={"upsert": [{"tmp_id": "x", **PRODUCT, "seller_id": seller.me["id"]}]}
    )
    assert r.status_code == 200
    assert len((await seller.get("/api/seller/products")).json()) == 1
    item = (await seller.get("/api/seller/products")).json()[0]
    assert item["qty"] == 12


def _xlsx(rows: list[list], header=True) -> bytes:
    wb = Workbook()
    ws = wb.active
    if header:
        ws.append(["Материал", "Ширина мм", "Длина мм", "Толщина мм", "Кол-во шт", "Цена/шт ₸", "Город", "Заметки"])
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


async def test_import_rejects_fake_xlsx(seller):
    # test 8a: exe renamed to xlsx
    exe = b"MZ\x90\x00\x03\x00\x00\x00" + b"\x00" * 200
    r = await seller.post("/api/seller/products/import/preview", files={"file": ("tovary.xlsx", exe)})
    assert r.status_code == 400 and r.json()["detail"]["code"] == "file_type"
    r = await seller.post("/api/seller/products/import/preview", files={"file": ("tovary.xls", _xlsx([]))})
    assert r.status_code == 400


async def test_import_rejects_2001_rows(seller):
    # test 8b
    rows = [["ЛДСП", 400, 700, 16, 1, 1000, "Алматы", ""]] * 2001
    r = await seller.post("/api/seller/products/import/preview", files={"file": ("big.xlsx", _xlsx(rows))})
    assert r.status_code == 400 and r.json()["detail"]["code"] == "too_many_rows"
    rows = rows[:2000]
    r = await seller.post("/api/seller/products/import/preview", files={"file": ("ok.xlsx", _xlsx(rows))})
    assert r.status_code == 200 and r.json()["ok"] == 2000


async def test_import_preview_and_commit(seller):
    # an old file with thickness / price / city columns still imports: those columns are ignored
    await add_product(seller)
    data = _xlsx(
        [
            ["МДФ", 2070, 2800, 16, 25, 14500, "Алматы", "Целые"],
            ["Фанера", "1525", "1525", "18", "40", "9800", "Алматы", None],
            ["", 1, 1, 1, 1, 1, "Алматы", ""],  # no material
            ["ДВП", 1220, 2440, 3, "=A1*2", 2900, "Алматы", ""],  # formula ignored → qty missing
        ]
    )
    r = await seller.post("/api/seller/products/import/preview", files={"file": ("t.xlsx", data)})
    assert r.status_code == 200
    p = r.json()
    assert p["total"] == 4 and p["ok"] == 2 and p["bad"] == 2
    assert p["rows"][2]["errors"] == {"material": "required"}
    assert p["rows"][3]["errors"] == {"qty": "required"}
    rows = [x["data"] for x in p["rows"]]
    r = await seller.post("/api/seller/products/import/commit", json={"mode": "append", "rows": rows})
    assert r.json() == {"created": 2, "skipped": 2, "deleted": 0}
    assert len((await seller.get("/api/seller/products")).json()) == 3
    r = await seller.post("/api/seller/products/import/commit", json={"mode": "replace", "rows": rows[:1]})
    assert r.json() == {"created": 1, "skipped": 0, "deleted": 3}
    assert len((await seller.get("/api/seller/products")).json()) == 1


async def test_template_and_export(seller):
    await add_product(seller)
    await seller.patch("/api/users/me", json={"locale": "en"})
    r = await seller.get("/api/seller/products/template.xlsx")
    assert r.status_code == 200
    ws = load_workbook(io.BytesIO(r.content)).active
    assert ws["A1"].value == "Material" and ws["B1"].value == "Width mm"
    r = await seller.get("/api/seller/products/export.xlsx")
    ws = load_workbook(io.BytesIO(r.content)).active
    heads = [c.value for c in ws[1]]
    assert heads == ["Material", "Width mm", "Length mm", "Qty pcs", "L1", "L2", "W1", "W2", "Notes"]
    assert ws["A2"].value == "ЛДСП Bkwalnut" and ws["B2"].value == 400 and ws["D2"].value == 12


async def test_product_edges(seller, buyer):
    # edge values from the table / paste: «да», «+», «1» → on; empty → off
    pid = await add_product(seller, edge_l1="да", edge_l2="+", edge_w1="", edge_w2="1")
    p = (await seller.get("/api/seller/products")).json()[0]
    assert (p["edge_l1"], p["edge_l2"], p["edge_w1"], p["edge_w2"]) == (True, True, False, True)
    r = await seller.patch("/api/seller/products/bulk", json={"upsert": [{"id": pid, "edge_l2": "0"}]})
    assert r.json()["errors"] == []
    assert (await seller.get("/api/seller/products")).json()[0]["edge_l2"] is False

    # export: Да / empty in L1..W2; the file imports back with the same edges
    r = await seller.get("/api/seller/products/export.xlsx")
    ws = load_workbook(io.BytesIO(r.content)).active
    assert [c.value for c in ws[2]][4:8] == ["Да", None, None, "Да"]
    r = await seller.post("/api/seller/products/import/preview", files={"file": ("e.xlsx", r.content)})
    row = r.json()["rows"][0]["data"]
    assert (row["edge_l1"], row["edge_l2"], row["edge_w1"], row["edge_w2"]) == (True, False, False, True)

    # buyer sees edges in the catalog; a new draft line starts with them
    item = (await buyer.get("/api/catalog")).json()["items"][0]
    assert item["edge_l1"] and item["edge_w2"] and not item["edge_l2"]
    cart = (await buyer.put(f"/api/buyer/cart/{pid}", json={"qty": 1})).json()
    line = cart["groups"][0]["lines"][0]
    assert (line["edge_l1"], line["edge_l2"], line["edge_w1"], line["edge_w2"]) == (True, False, False, True)
