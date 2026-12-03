"""Файл для станка: a flat parts list for cutting software (GibLab, Базис-Раскрой).

Row 1 = headers, then one row per part, numbers only, no title block or totals, so the
programs' "import from Excel / text file" puts the rows straight into their parts table:
Длина, Ширина, Кол-во, then edge banding per side (1 = edge, 0 = none), then material.

Headers stay in Russian whatever the UI language: these programs are used in Russian.
Базис-Раскрой reads .xlsx through a column-mapping dialog (manual, 5.2.5) with "skip first row".
GibLab's Excel import is unverified; its native .project format is not implemented.
"""

import csv
import io

from openpyxl import Workbook

from app.core.edges import EDGE_FIELDS, EDGE_HEADERS
from app.excel.writer import autosize, clean, num, to_bytes, write_table

HEADERS = ["Длина", "Ширина", "Кол-во", *EDGE_HEADERS]
MATERIAL = "Материал"


def _text(v: str | None) -> str:
    """CSV has no cell types: a leading = + - @ would run as a formula in Excel."""
    v = clean(v or "")
    return "'" + v if v[:1] in ("=", "+", "-", "@") else v


def _rows(items: list[dict]) -> tuple[list[str], list[list]]:
    with_mat = any(i.get("material") for i in items)
    header = [*HEADERS, *([MATERIAL] if with_mat else [])]
    rows = [
        [
            num(i["length_mm"]),
            num(i["width_mm"]),
            i["qty"],
            *(1 if i.get(f) else 0 for f in EDGE_FIELDS),
            *([_text(i.get("material"))] if with_mat else []),
        ]
        for i in items
    ]
    return header, rows


def saw_xlsx(items: list[dict]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Детали"
    header, rows = _rows(items)
    write_table(ws, 1, header, rows)
    autosize(ws)
    return to_bytes(wb)


def saw_csv(items: list[dict]) -> bytes:
    """Semicolon-separated, Windows-1251 (what Russian-language Windows programs open by default)."""
    header, rows = _rows(items)
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";", lineterminator="\r\n")
    w.writerow(header)
    for r in rows:
        w.writerow([str(v).replace(".", ",") if isinstance(v, float) else v for v in r])
    return buf.getvalue().encode("cp1251", errors="replace")
