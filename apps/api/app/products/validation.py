"""Shared product field validation for table edits and Excel import."""

from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from app.core.edges import EDGE_FIELDS, parse_edge

LIMITS = {
    "width_mm": (Decimal("0.1"), Decimal("10000")),
    "length_mm": (Decimal("0.1"), Decimal("10000")),
    "qty": (1, 100_000),
}
TEXT_LIMITS = {"material": 120, "note": 500}
REQUIRED = ("material", "width_mm", "length_mm", "qty")
FIELDS = (*REQUIRED, *EDGE_FIELDS, "note")


def _to_decimal(v) -> Decimal | None:
    if v is None:
        return None
    if isinstance(v, bool):
        return None
    if isinstance(v, int | float | Decimal):
        d = Decimal(str(v))
    else:
        s = str(v).strip().replace(" ", "").replace(" ", "").replace(",", ".")
        if not s:
            return None
        try:
            d = Decimal(s)
        except InvalidOperation:
            return None
    if not d.is_finite():
        return None
    return d


def clean_field(field: str, value) -> tuple[object | None, str | None]:
    """Returns (clean_value, error_code)."""
    if field in EDGE_FIELDS:
        return parse_edge(value), None
    if field in TEXT_LIMITS:
        s = "" if value is None else str(value).strip()
        if field != "note" and not s:
            return None, "required"
        if len(s) > TEXT_LIMITS[field]:
            return None, "too_long"
        return s, None
    if field in LIMITS:
        d = _to_decimal(value)
        if d is None:
            return None, "required" if value in (None, "") else "not_number"
        lo, hi = LIMITS[field]
        if field == "qty":
            if d != d.to_integral_value():
                return None, "not_integer"
            d = int(d)
        else:
            d = d.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
        if d < lo or d > hi:
            return None, "out_of_range"
        return d, None
    return None, "unknown_field"


def clean_row(data: dict, partial: bool = False) -> tuple[dict, dict[str, str]]:
    clean: dict = {}
    errors: dict[str, str] = {}
    for field in FIELDS:
        if field not in data:
            if not partial and field in REQUIRED:
                errors[field] = "required"
            continue
        v, e = clean_field(field, data[field])
        if e:
            errors[field] = e
        else:
            clean[field] = v
    if not partial:
        clean.setdefault("note", "")
        for f in EDGE_FIELDS:
            clean.setdefault(f, False)
    return clean, errors
