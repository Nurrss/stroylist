"""Файл для станка in the layout of GibLab's own «Импорт из Excel» example (giblab.com → Справка).

Sheet «детали», row 1 = headers, parts from row 2. Columns (letters as in GibLab's example, so the
import profile is: Лист «детали», Начальная строка 2, Длина B, Ширина C, Количество D, Текстура E,
Наименование F, Кромка: Сверху G, Снизу H, Слева I, Справа J, Описание K):

  A Материал | B Длина | C Ширина | D Количество | E Текстура | F Наименование
  G ОВ | H ОН | I ОЛ | J ОП | K Описание

GibLab reads an edge cell as the NAME of the edge band (an empty cell = no edge), so a banded side
gets «Кромка», never 1/0. ОВ/ОН are the long sides (L1/L2), ОЛ/ОП the short ones (W1/W2).
Текстура is left empty: the order doesn't say whether a part may be rotated.
Базис-Раскрой reads the same .xlsx through its column-mapping dialog (manual 5.2.5).
"""

import csv
import io

from openpyxl import Workbook

from app.core.edges import EDGE_FIELDS
from app.excel.writer import autosize, clean, num, to_bytes, write_table

SHEET = "детали"
HEADERS = ["Материал", "Длина", "Ширина", "Количество", "Текстура", "Наименование", "ОВ", "ОН", "ОЛ", "ОП", "Описание"]
EDGE = "Кромка"


def _text(v: str | None) -> str:
    """CSV has no cell types: a leading = + - @ would run as a formula in Excel."""
    v = clean(v or "")
    return "'" + v if v[:1] in ("=", "+", "-", "@") else v


def _rows(items: list[dict], number: int | str) -> list[list]:
    return [
        [
            _text(i.get("material")),
            num(i["length_mm"]),
            num(i["width_mm"]),
            i["qty"],
            None,
            f"Деталь {n}",
            *(EDGE if i.get(f) else None for f in EDGE_FIELDS),  # L1 L2 W1 W2 → ОВ ОН ОЛ ОП
            f"Заказ № {number}",
        ]
        for n, i in enumerate(items, 1)
    ]


def saw_xlsx(items: list[dict], number: int | str) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = SHEET
    write_table(ws, 1, HEADERS, _rows(items, number))
    autosize(ws)
    return to_bytes(wb)


def saw_csv(items: list[dict], number: int | str) -> bytes:
    """Same columns; semicolon-separated, Windows-1251."""
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";", lineterminator="\r\n")
    w.writerow(HEADERS)
    for r in _rows(items, number):
        w.writerow(["" if v is None else str(v).replace(".", ",") if isinstance(v, float) else v for v in r])
    return buf.getvalue().encode("cp1251", errors="replace")
