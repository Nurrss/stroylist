import uuid
from datetime import date, timedelta

from fastapi import APIRouter, Depends, File, Request, UploadFile
from fastapi.responses import Response
from openpyxl import Workbook
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.db import get_db, utcnow
from app.core.deps import require_active_access
from app.core.edges import EDGE_FIELDS
from app.core.errors import err
from app.core.ratelimit import limiter
from app.excel.i18n import PRODUCT_FIELDS, PRODUCT_HEADERS, YES, loc
from app.excel.reader import read_product_rows, validate_xlsx_upload
from app.excel.writer import XLSX_MEDIA, autosize, to_bytes, write_table, xlsx_response_headers
from app.products.models import Product
from app.products.schemas import (
    BulkError,
    BulkIn,
    BulkOut,
    BulkSaved,
    BulkUpsertItem,
    ImportCommitIn,
    ImportCommitOut,
    ImportPreviewOut,
    ImportRow,
    ProductOut,
)
from app.products.validation import clean_row
from app.users.models import User

router = APIRouter(prefix="/api/seller/products", tags=["seller-products"])
seller = require_active_access("seller")

SORTS = {
    "material": Product.material,
    "width_mm": Product.width_mm,
    "length_mm": Product.length_mm,
    "qty": Product.qty,
    "created_at": Product.created_at,
    "updated_at": Product.updated_at,
}


@router.get("", response_model=list[ProductOut])
async def list_products(
    q: str | None = None,
    sort: str = "created_at",
    order: str = "asc",
    user: User = Depends(seller),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Product).where(Product.seller_id == user.id)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Product.material.ilike(like), Product.note.ilike(like)))
    col = SORTS.get(sort, Product.created_at)
    stmt = stmt.order_by(col.desc() if order == "desc" else col.asc(), Product.id)
    return (await db.scalars(stmt)).all()


def _item_data(item: BulkUpsertItem) -> dict:
    return {k: v for k, v in item.model_dump(exclude_unset=True).items() if k in PRODUCT_FIELDS}


@router.patch("/bulk", response_model=BulkOut)
async def bulk(body: BulkIn, user: User = Depends(seller), db: AsyncSession = Depends(get_db)):
    ids = [i.id for i in body.upsert if i.id] + list(body.delete)
    owned: dict[uuid.UUID, Product] = {}
    if ids:
        rows = (
            await db.scalars(select(Product).where(Product.id.in_(ids), Product.seller_id == user.id).with_for_update())
        ).all()
        owned = {p.id: p for p in rows}
        if any(i not in owned for i in ids):
            # someone else's id (or deleted): reject the whole batch
            raise err(404, "product_not_found")
    now = utcnow()
    saved: list[BulkSaved] = []
    errors: list[BulkError] = []
    new_products: list[tuple[str | None, Product]] = []
    for item in body.upsert:
        data = _item_data(item)
        clean, errs = clean_row(data, partial=item.id is not None)
        if errs:
            errors.append(BulkError(tmp_id=item.tmp_id, id=item.id, errors=errs))
            if item.id is None:
                continue
        if item.id is not None:
            p = owned[item.id]
            if clean:
                for k, v in clean.items():
                    setattr(p, k, v)
                p.updated_at = now
            saved.append(BulkSaved(tmp_id=item.tmp_id, id=p.id, updated_at=p.updated_at))
        else:
            ts = now + timedelta(microseconds=len(new_products))  # keep paste order stable
            p = Product(seller_id=user.id, created_at=ts, updated_at=ts, **clean)
            db.add(p)
            new_products.append((item.tmp_id, p))
    if body.delete:
        await db.execute(delete(Product).where(Product.id.in_(body.delete), Product.seller_id == user.id))
    await db.flush()
    saved.extend(BulkSaved(tmp_id=t, id=p.id, updated_at=p.updated_at) for t, p in new_products)
    await db.commit()
    return BulkOut(saved=saved, deleted=list(body.delete), errors=errors)


@router.patch("/{product_id}", response_model=ProductOut)
async def update_one(
    product_id: uuid.UUID, body: BulkUpsertItem, user: User = Depends(seller), db: AsyncSession = Depends(get_db)
):
    p = await db.scalar(select(Product).where(Product.id == product_id, Product.seller_id == user.id))
    if p is None:
        raise err(404, "product_not_found")
    clean, errs = clean_row(_item_data(body), partial=True)
    if errs:
        raise err(422, "validation", fields=errs)
    for k, v in clean.items():
        setattr(p, k, v)
    p.updated_at = utcnow()
    await db.commit()
    return p


@router.delete("/{product_id}", status_code=204)
async def delete_one(product_id: uuid.UUID, user: User = Depends(seller), db: AsyncSession = Depends(get_db)):
    res = await db.execute(delete(Product).where(Product.id == product_id, Product.seller_id == user.id))
    if res.rowcount == 0:
        raise err(404, "product_not_found")
    await db.commit()
    return Response(status_code=204)


# ---- Excel -----------------------------------------------------------------------------------


@router.get("/template.xlsx")
async def template(user: User = Depends(seller)):
    lang = loc(user.locale)
    wb = Workbook()
    ws = wb.active
    ws.title = "Products"
    write_table(ws, 1, PRODUCT_HEADERS[lang], [["ЛДСП Bkwalnut", 400, 751, 12, YES[lang], YES[lang], "", "", ""]])
    autosize(ws, min_width=12)
    ws.freeze_panes = "A2"
    return Response(to_bytes(wb), media_type=XLSX_MEDIA, headers=xlsx_response_headers("stroylist-template.xlsx"))


@router.get("/export.xlsx")
async def export(user: User = Depends(seller), db: AsyncSession = Depends(get_db)):
    lang = loc(user.locale)
    products = (
        await db.scalars(select(Product).where(Product.seller_id == user.id).order_by(Product.created_at, Product.id))
    ).all()
    wb = Workbook()
    ws = wb.active
    ws.title = "Products"
    write_table(
        ws,
        1,
        PRODUCT_HEADERS[lang],
        [
            [
                p.material,
                p.width_mm,
                p.length_mm,
                p.qty,
                *(YES[lang] if getattr(p, f) else "" for f in EDGE_FIELDS),
                p.note,
            ]
            for p in products
        ],
    )
    autosize(ws, min_width=12)
    ws.freeze_panes = "A2"
    name = f"tovary-{date.today().isoformat()}.xlsx"
    return Response(to_bytes(wb), media_type=XLSX_MEDIA, headers=xlsx_response_headers(name))


def _json_safe(d: dict) -> dict:
    return {k: (str(v) if v is not None and not isinstance(v, str | int) else v) for k, v in d.items()}


@router.post("/import/preview", response_model=ImportPreviewOut)
@limiter.limit("20/hour")
async def import_preview(request: Request, file: UploadFile = File(...), user: User = Depends(seller)):
    data = await file.read(settings.import_max_bytes + 1)
    validate_xlsx_upload(file.filename or "", data, settings.import_max_bytes)
    raw_rows = read_product_rows(data, settings.import_max_rows)
    rows: list[ImportRow] = []
    for i, raw in enumerate(raw_rows, start=2):
        clean, errs = clean_row(raw)
        shown = {k: raw.get(k) for k in PRODUCT_FIELDS}
        if not errs:
            shown.update(clean)
        rows.append(ImportRow(row=i, data=_json_safe(shown), errors=errs))
    ok = sum(1 for r in rows if not r.errors)
    return ImportPreviewOut(total=len(rows), ok=ok, bad=len(rows) - ok, rows=rows)


@router.post("/import/commit", response_model=ImportCommitOut)
@limiter.limit("30/hour")
async def import_commit(
    request: Request, body: ImportCommitIn, user: User = Depends(seller), db: AsyncSession = Depends(get_db)
):
    now = utcnow()
    valid = []
    for raw in body.rows:
        clean, errs = clean_row({k: raw.get(k) for k in PRODUCT_FIELDS if k in raw})
        if not errs:
            valid.append(clean)
    deleted = 0
    # one transaction: replace = delete all + insert
    if body.mode == "replace":
        deleted = await db.scalar(select(func.count()).select_from(Product).where(Product.seller_id == user.id))
        await db.execute(delete(Product).where(Product.seller_id == user.id))
    for i, clean in enumerate(valid):
        ts = now + timedelta(microseconds=i)
        db.add(Product(seller_id=user.id, created_at=ts, updated_at=ts, **clean))
    await db.commit()
    return ImportCommitOut(created=len(valid), skipped=len(body.rows) - len(valid), deleted=deleted or 0)
