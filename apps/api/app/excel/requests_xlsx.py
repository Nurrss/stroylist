from datetime import datetime
from zoneinfo import ZoneInfo

from openpyxl import Workbook
from openpyxl.styles import Font

from app.excel.i18n import EDGE_HEADERS, REQUEST_TEXT, loc
from app.excel.writer import autosize, to_bytes, write_table
from app.requests.models import EDGE_FIELDS

ALMATY = ZoneInfo("Asia/Almaty")
BOLD = Font(bold=True)
TITLE = Font(bold=True, size=14)

# The buyer does not see thickness, price or city; the seller sees the full row. Both see edges (кромка).


def fmt_dt(dt: datetime) -> str:
    return dt.astimezone(ALMATY).strftime("%d.%m.%Y %H:%M")


def _party(p, role: str) -> str:
    return f"{p['name']}, {p['phone']}" if role == "buyer" else f"{p['name']}, {p['city']}, {p['phone']}"


def _edges(i: dict, yes: str) -> list[str]:
    return [yes if i.get(f) else "" for f in EDGE_FIELDS]


def _cols(t: dict, role: str) -> list[str]:
    return [*(t["cols_buyer"] if role == "buyer" else t["cols"]), *EDGE_HEADERS]


def _row(i: dict, t: dict, role: str) -> list:
    if role == "buyer":
        base = [i["material"], i["width_mm"], i["length_mm"], i["qty"]]
    else:
        base = [
            i["material"],
            i["width_mm"],
            i["length_mm"],
            i["thickness_mm"],
            i["qty"],
            i["price_kzt"],
            i["price_kzt"] * i["qty"],
        ]
    return [*base, *_edges(i, t["yes"])]


def _block(
    ws,
    row: int,
    lang: str,
    role: str,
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
    meta.append((t["buyer"], _party(buyer, role)))
    if seller:
        meta.append((t["seller"], _party(seller, role)))
    if comment:
        meta.append((t["comment"], comment))
    for k, v in meta:
        ws.cell(row=row, column=1, value=k).font = BOLD
        ws.cell(row=row, column=2, value=v)
        row += 1
    row += 1
    last = write_table(ws, row, _cols(t, role), [_row(i, t, role) for i in items])
    total_row = last + 1
    ws.cell(row=total_row, column=1, value=t["total"]).font = BOLD
    qty_col = 4 if role == "buyer" else 5
    ws.cell(row=total_row, column=qty_col, value=sum(i["qty"] for i in items)).font = BOLD
    if role != "buyer":
        ws.cell(row=total_row, column=7, value=sum(i["price_kzt"] * i["qty"] for i in items)).font = BOLD
        for r in range(row + 1, total_row + 1):
            for c in (6, 7):
                ws.cell(row=r, column=c).number_format = "#,##0"
    return total_row + 2


def single_request(locale: str, req: dict, *, viewer_role: str) -> bytes:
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
        viewer_role,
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
            "buyer",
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
    buyer_view = viewer_role == "buyer"
    wb = Workbook()
    ws = wb.active
    ws.title = t["list"][:31]
    other = t["seller"] if buyer_view else t["buyer"]
    if buyer_view:
        head = ["№", t["date"], other, t["phone"], t["status"], t["items"], t["qty"], t["comment"]]
    else:
        head = ["№", t["date"], other, t["phone"], t["city"], t["status"], t["items"], t["sum"], t["comment"]]
    rows = []
    for r in reqs:
        cp = r["counterpart"]
        status = t["statuses"].get(r["status"], r["status"])
        if buyer_view:
            qty = sum(i["qty"] for i in r["items"])
            rows.append([r["number"], fmt_dt(r["created_at"]), cp["name"], cp["phone"], status, len(r["items"]), qty])
        else:
            amount = sum(i["price_kzt"] * i["qty"] for i in r["items"])
            rows.append(
                [
                    r["number"],
                    fmt_dt(r["created_at"]),
                    cp["name"],
                    cp["phone"],
                    cp["city"],
                    status,
                    len(r["items"]),
                    amount,
                ]
            )
        rows[-1].append(r["comment"])
    write_table(ws, 1, head, rows)
    last = len(reqs) + 2
    ws.cell(row=last, column=1, value=t["total"]).font = BOLD
    if buyer_view:
        ws.cell(row=last, column=6, value=sum(len(r["items"]) for r in reqs)).font = BOLD
        ws.cell(row=last, column=7, value=sum(i["qty"] for r in reqs for i in r["items"])).font = BOLD
    else:
        ws.cell(row=last, column=7, value=sum(len(r["items"]) for r in reqs)).font = BOLD
        total = sum(i["price_kzt"] * i["qty"] for r in reqs for i in r["items"])
        ws.cell(row=last, column=8, value=total).font = BOLD
    autosize(ws)
    ws2 = wb.create_sheet(t["all_items"][:31])
    write_table(
        ws2,
        1,
        ["№", other, *_cols(t, viewer_role)],
        [[r["number"], r["counterpart"]["name"], *_row(i, t, viewer_role)] for r in reqs for i in r["items"]],
    )
    autosize(ws2)
    return to_bytes(wb)
