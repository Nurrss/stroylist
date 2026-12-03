import io
from collections.abc import Iterable, Sequence
from decimal import Decimal

from openpyxl import Workbook
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

HEADER_FILL = PatternFill("solid", fgColor="F7F8FA")
BOLD = Font(bold=True)


def num(v):
    """Excel needs real numbers, not strings. Whole decimals become int."""
    if isinstance(v, Decimal):
        return int(v) if v == v.to_integral_value() else float(v)
    return clean(v) if isinstance(v, str) else v


def clean(s: str) -> str:
    """Control characters (pasted text) make openpyxl raise; drop them."""
    return ILLEGAL_CHARACTERS_RE.sub("", s)


def write_table(ws: Worksheet, start_row: int, headers: Sequence[str], rows: Iterable[Sequence]) -> int:
    for c, h in enumerate(headers, 1):
        cell = ws.cell(row=start_row, column=c, value=h)
        cell.font = BOLD
        cell.fill = HEADER_FILL
        cell.alignment = Alignment(vertical="center")
    r = start_row
    for row in rows:
        r += 1
        for c, v in enumerate(row, 1):
            ws.cell(row=r, column=c, value=num(v))
    return r


def autosize(ws: Worksheet, min_width: int = 8, max_width: int = 60) -> None:
    widths: dict[int, int] = {}
    for row in ws.iter_rows():
        for cell in row:
            if cell.value is None:
                continue
            length = max(len(line) for line in str(cell.value).split("\n"))  # multi-line cells
            widths[cell.column] = max(widths.get(cell.column, 0), length)
    for col, w in widths.items():
        ws.column_dimensions[get_column_letter(col)].width = max(min_width, min(max_width, w + 2))


def to_bytes(wb: Workbook) -> bytes:
    # user text starting with "=" must stay text: we never write formulas
    for ws in wb.worksheets:
        for row in ws.iter_rows():
            for cell in row:
                if cell.data_type == "f":
                    cell.data_type = "s"
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def xlsx_response_headers(filename: str) -> dict[str, str]:
    return {"Content-Disposition": f'attachment; filename="{filename}"'}


XLSX_MEDIA = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
