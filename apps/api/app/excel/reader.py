import io
import zipfile

from openpyxl import load_workbook

from app.core.errors import err
from app.excel.i18n import PRODUCT_FIELDS, PRODUCT_HEADERS

ZIP_MAGIC = b"PK\x03\x04"


def _norm(s: str) -> str:
    return "".join(ch for ch in s.lower() if ch.isalnum())


HEADER_MAP: dict[str, str] = {}
for _lang, _heads in PRODUCT_HEADERS.items():
    for _field, _h in zip(PRODUCT_FIELDS, _heads, strict=True):
        HEADER_MAP[_norm(_h)] = _field
HEADER_MAP.update(
    {
        _norm(k): v
        for k, v in {
            "Ширина": "width_mm",
            "Длина": "length_mm",
            "Толщина": "thickness_mm",
            "Количество": "qty",
            "Кол-во": "qty",
            "Цена": "price_kzt",
            "Заметка": "note",
            "Примечание": "note",
            "Width": "width_mm",
            "Length": "length_mm",
            "Thickness": "thickness_mm",
            "Qty": "qty",
            "Price": "price_kzt",
            "Note": "note",
        }.items()
    }
)


def validate_xlsx_upload(filename: str, data: bytes, max_bytes: int) -> None:
    if not filename.lower().endswith(".xlsx"):
        raise err(400, "file_type")
    if len(data) > max_bytes:
        raise err(413, "file_too_large")
    if not data.startswith(ZIP_MAGIC):
        raise err(400, "file_type")
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            names = set(z.namelist())
            if "[Content_Types].xml" not in names or "xl/workbook.xml" not in names:
                raise err(400, "file_type")
            total = sum(i.file_size for i in z.infolist())
            if total > max_bytes * 20:  # zip bomb guard
                raise err(413, "file_too_large")
    except zipfile.BadZipFile:
        raise err(400, "file_type")


def _cell_value(v):
    # formulas are ignored: only literal values are taken
    if isinstance(v, str) and v.startswith("="):
        return None
    return v


def read_product_rows(data: bytes, max_rows: int) -> list[dict]:
    """Returns raw dicts keyed by product field. Raises if too many rows."""
    try:
        wb = load_workbook(io.BytesIO(data), read_only=True, data_only=False)
    except Exception:  # noqa: BLE001
        raise err(400, "file_unreadable")
    ws = wb.worksheets[0]
    rows_iter = ws.iter_rows(values_only=True)
    first = next(rows_iter, None)
    if first is None:
        return []
    mapping: dict[int, str] = {}
    for i, h in enumerate(first):
        if isinstance(h, str) and _norm(h) in HEADER_MAP:
            mapping[i] = HEADER_MAP[_norm(h)]
    data_rows: list[tuple] = []
    if len(mapping) < 3:  # no header row: use column order
        mapping = dict(enumerate(PRODUCT_FIELDS))
        data_rows.append(first)
    out: list[dict] = []
    for row in [*data_rows, *rows_iter]:
        if row is None or all(c is None or (isinstance(c, str) and not c.strip()) for c in row):
            continue
        if len(out) >= max_rows:
            wb.close()
            raise err(400, "too_many_rows", max=max_rows)
        item = {}
        for i, field in mapping.items():
            item[field] = _cell_value(row[i]) if i < len(row) else None
        out.append(item)
    wb.close()
    return out
