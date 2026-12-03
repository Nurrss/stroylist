from datetime import datetime
from zoneinfo import ZoneInfo

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font

from app.core.edges import EDGE_FIELDS, EDGE_HEADERS
from app.excel.i18n import REQUEST_TEXT, loc
from app.excel.writer import autosize, clean, to_bytes, write_table

ALMATY = ZoneInfo("Asia/Almaty")
BOLD = Font(bold=True)
TITLE = Font(bold=True, size=14)
WRAP = Alignment(wrap_text=True, vertical="top")

# Catalog requests: material, width, length, qty + edge banding (кромка) L1/L2/W1/W2.
# Мебельщик's cutting orders have no material: length, width, qty + L1/L2/W1/W2 (as on the paper form).


def fmt_dt(dt: datetime) -> str:
    return dt.astimezone(ALMATY).strftime("%d.%m.%Y %H:%M")


def _party(p) -> str:
    return f"{p['name']}, {p['phone']}" if p.get("phone") else p["name"]


def _num(v) -> str:
    return f"{float(v):g}"


def _with_material(items: list[dict]) -> bool:
    return any(i.get("material") for i in items)


def _name(i: dict) -> str:
    """'ЛДСП Bkwalnut 400×751' or, for a cutting order, '2500×600' (length × width)."""
    if i.get("material"):
        return f"{i['material']} {_num(i['width_mm'])}×{_num(i['length_mm'])}"
    return f"{_num(i['length_mm'])}×{_num(i['width_mm'])}"


def _cols(t: dict, mat: bool) -> list[str]:
    if mat:
        return [*t["cols"], *EDGE_HEADERS]
    _m, w, ln, q = t["cols"]
    return [ln, w, q, *EDGE_HEADERS]


def _row(i: dict, t: dict, mat: bool) -> list:
    edges = [t["yes"] if i.get(f) else "" for f in EDGE_FIELDS]
    if mat:
        return [i["material"], i["width_mm"], i["length_mm"], i["qty"], *edges]
    return [i["length_mm"], i["width_mm"], i["qty"], *edges]


def _block(
    ws,
    row: int,
    lang: str,
    *,
    title: str,
    date: datetime | None,
    buyer: dict,
    seller: dict | None,
    comment: str,
    status: str | None,
    items: list[dict],
) -> int:
    t = REQUEST_TEXT[lang]
    ws.cell(row=row, column=1, value=clean(title)).font = TITLE
    row += 1
    meta = []
    if date:
        meta.append((t["date"], fmt_dt(date)))
    if status:
        meta.append((t["status"], t["statuses"].get(status, status)))
    meta.append((t["buyer"], _party(buyer)))
    if seller:
        meta.append((t["seller"], _party(seller)))
    if comment:
        meta.append((t["comment"], comment))
    for k, v in meta:
        ws.cell(row=row, column=1, value=k).font = BOLD
        ws.cell(row=row, column=2, value=clean(v))
        row += 1
    row += 1
    mat = _with_material(items)
    last = write_table(ws, row, _cols(t, mat), [_row(i, t, mat) for i in items])
    total_row = last + 1
    ws.cell(row=total_row, column=1, value=t["total"]).font = BOLD
    ws.cell(row=total_row, column=4 if mat else 3, value=sum(i["qty"] for i in items)).font = BOLD
    return total_row + 2


def single_request(locale: str, req: dict) -> bytes:
    """req: number, created_at, status, comment, buyer{}, seller{}, items[]"""
    lang = loc(locale)
    t = REQUEST_TEXT[lang]
    wb = Workbook()
    ws = wb.active
    ws.title = f"{t['request']} {req['number']}"
    _block(
        ws,
        1,
        lang,
        title=f"{t['request']} № {req['number']}",
        date=req["created_at"],
        buyer=req["buyer"],
        seller=req["seller"],
        comment=req["comment"],
        status=req["status"],
        items=req["items"],
    )
    autosize(ws)
    return to_bytes(wb)


def order_draft(locale: str, buyer: dict, items: list[dict], comment: str) -> bytes:
    """Мебельщик's saved cutting list, before it is sent to a centre."""
    lang = loc(locale)
    t = REQUEST_TEXT[lang]
    wb = Workbook()
    ws = wb.active
    ws.title = t["draft"][:31]
    _block(
        ws, 1, lang, title=t["draft"], date=None, buyer=buyer, seller=None, comment=comment, status=None, items=items
    )
    autosize(ws)
    return to_bytes(wb)


def draft(locale: str, buyer: dict, groups: list[dict]) -> bytes:
    """Buyer's whole draft, one block per seller."""
    lang = loc(locale)
    t = REQUEST_TEXT[lang]
    wb = Workbook()
    ws = wb.active
    ws.title = t["draft"][:31]
    row = 1
    for g in groups:
        row = _block(
            ws,
            row,
            lang,
            title=t["draft"] + " — " + g["seller"]["name"],
            date=None,
            buyer=buyer,
            seller=g["seller"],
            comment="",
            status=None,
            items=g["items"],
        )
    autosize(ws)
    return to_bytes(wb)


def request_list(locale: str, reqs: list[dict], *, viewer_role: str) -> bytes:
    """Sheet 1: one line per request. Sheet 2: every item of every request."""
    lang = loc(locale)
    t = REQUEST_TEXT[lang]
    wb = Workbook()
    ws = wb.active
    ws.title = t["list"][:31]
    other = t["seller"] if viewer_role == "buyer" else t["buyer"]
    # the buyer doesn't see sellers' phones, so the phone column is seller-only
    show_phone = viewer_role == "seller"
    header = ["№", t["date"], other, *([t["phone"]] if show_phone else [])]
    header += [t["status"], t["names"], t["qty"], t["comment"]]
    names_col = header.index(t["names"]) + 1
    qty_col = names_col + 1
    write_table(
        ws,
        1,
        header,
        [
            [
                r["number"],
                fmt_dt(r["created_at"]),
                r["counterpart"]["name"],
                *([r["counterpart"]["phone"]] if show_phone else []),
                t["statuses"].get(r["status"], r["status"]),
                "\n".join(_name(i) for i in r["items"]),
                sum(i["qty"] for i in r["items"]),
                r["comment"],
            ]
            for r in reqs
        ],
    )
    for row in ws.iter_rows(min_row=2, min_col=names_col, max_col=names_col):
        row[0].alignment = WRAP
    last = len(reqs) + 2
    ws.cell(row=last, column=1, value=t["total"]).font = BOLD
    ws.cell(row=last, column=qty_col, value=sum(i["qty"] for r in reqs for i in r["items"])).font = BOLD
    autosize(ws)
    ws2 = wb.create_sheet(t["all_items"][:31])
    mat = _with_material([i for r in reqs for i in r["items"]])
    write_table(
        ws2,
        1,
        ["№", other, *_cols(t, mat)],
        [[r["number"], r["counterpart"]["name"], *_row(i, t, mat)] for r in reqs for i in r["items"]],
    )
    autosize(ws2)
    return to_bytes(wb)
