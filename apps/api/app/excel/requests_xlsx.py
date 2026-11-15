from datetime import datetime
from zoneinfo import ZoneInfo

from openpyxl import Workbook
from openpyxl.styles import Font

from app.excel.i18n import REQUEST_TEXT, loc
from app.excel.writer import autosize, to_bytes, write_table

ALMATY = ZoneInfo("Asia/Almaty")
BOLD = Font(bold=True)
TITLE = Font(bold=True, size=14)


def fmt_dt(dt: datetime) -> str:
    return dt.astimezone(ALMATY).strftime("%d.%m.%Y %H:%M")


def _party(p) -> str:
    return f"{p['name']}, {p['city']}, {p['phone']}"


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
    ws.cell(row=row, column=1, value=title).font = TITLE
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
        ws.cell(row=row, column=2, value=v)
        row += 1
    row += 1
    last = write_table(
        ws,
        row,
        t["cols"],
        [
            [
                i["material"],
                i["width_mm"],
                i["length_mm"],
                i["thickness_mm"],
                i["qty"],
                i["price_kzt"],
                i["price_kzt"] * i["qty"],
            ]
            for i in items
        ],
    )
    total_row = last + 1
    ws.cell(row=total_row, column=1, value=t["total"]).font = BOLD
    qty = ws.cell(row=total_row, column=5, value=sum(i["qty"] for i in items))
    qty.font = BOLD
    s = ws.cell(row=total_row, column=7, value=sum(i["price_kzt"] * i["qty"] for i in items))
    s.font = BOLD
    for r in range(row + 1, total_row + 1):
        for c in (6, 7):
            ws.cell(row=r, column=c).number_format = "#,##0"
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


def draft(locale: str, buyer: dict, groups: list[dict]) -> bytes:
    """groups: [{seller{}, items[]}] — the whole draft, one block per seller."""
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
    write_table(
        ws,
        1,
        ["№", t["date"], other, t["phone"], t["city"], t["status"], t["items"], t["sum"], t["comment"]],
        [
            [
                r["number"],
                fmt_dt(r["created_at"]),
                r["counterpart"]["name"],
                r["counterpart"]["phone"],
                r["counterpart"]["city"],
                t["statuses"].get(r["status"], r["status"]),
                len(r["items"]),
                sum(i["price_kzt"] * i["qty"] for i in r["items"]),
                r["comment"],
            ]
            for r in reqs
        ],
    )
    last = len(reqs) + 2
    ws.cell(row=last, column=1, value=t["total"]).font = BOLD
    ws.cell(row=last, column=7, value=sum(len(r["items"]) for r in reqs)).font = BOLD
    ws.cell(row=last, column=8, value=sum(i["price_kzt"] * i["qty"] for r in reqs for i in r["items"])).font = BOLD
    autosize(ws)
    ws2 = wb.create_sheet(t["all_items"][:31])
    write_table(
        ws2,
        1,
        ["№", other, *t["cols"]],
        [
            [
                r["number"],
                r["counterpart"]["name"],
                i["material"],
                i["width_mm"],
                i["length_mm"],
                i["thickness_mm"],
                i["qty"],
                i["price_kzt"],
                i["price_kzt"] * i["qty"],
            ]
            for r in reqs
            for i in r["items"]
        ],
    )
    autosize(ws2)
    return to_bytes(wb)
