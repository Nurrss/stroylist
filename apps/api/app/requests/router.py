import uuid
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.catalog.router import visible_products
from app.core.audit import audit
from app.core.db import get_db, utcnow
from app.core.deps import has_active_access, require_active_access
from app.core.errors import err
from app.excel import requests_xlsx
from app.excel.saw import saw_csv, saw_xls, saw_xlsx
from app.excel.writer import XLSX_MEDIA, xlsx_response_headers
from app.products.models import Product
from app.requests.models import EDGE_FIELDS, CartItem, OrderDraft, Request, RequestItem
from app.requests.schemas import (
    CartGroup,
    CartLine,
    CartOut,
    CartQtyIn,
    Center,
    OrderDraftIn,
    OrderDraftOut,
    OrderLine,
    OrderSubmitIn,
    RequestDetail,
    RequestList,
    Status,
    StatusIn,
    SubmitIn,
    SubmitOut,
)
from app.requests.service import TRANSITIONS, detail, get_owned, list_requests, party
from app.users.models import User

buyer_router = APIRouter(prefix="/api/buyer", tags=["buyer-requests"])
seller_router = APIRouter(prefix="/api/seller/requests", tags=["seller-requests"])
buyer = require_active_access("buyer")
seller = require_active_access("seller")


def _filename(number: int | str, d: date | None = None) -> str:
    return f"zayavka-{number}-{(d or date.today()).isoformat()}.xlsx"


# ---- cart (draft) ----------------------------------------------------------------------------


async def build_cart(db: AsyncSession, user: User) -> CartOut:
    rows = (
        await db.execute(
            select(CartItem, Product, User)
            .join(Product, Product.id == CartItem.product_id)
            .join(User, User.id == Product.seller_id)
            .where(CartItem.buyer_id == user.id)
            .order_by(User.name, CartItem.created_at, CartItem.id)
        )
    ).all()
    groups: dict[uuid.UUID, CartGroup] = {}
    for ci, p, s in rows:
        g = groups.get(s.id)
        if g is None:
            g = groups[s.id] = CartGroup(seller_id=s.id, seller_name=s.name, lines=[], total_qty=0)
        available = (not p.is_hidden) and p.qty > 0 and has_active_access(s)
        qty = min(ci.qty, p.qty) if p.qty > 0 else ci.qty
        line = CartLine(
            product_id=p.id,
            material=p.material,
            width_mm=p.width_mm,
            length_mm=p.length_mm,
            stock=p.qty,
            qty=qty,
            available=available,
            **{f: getattr(ci, f) for f in EDGE_FIELDS},
        )
        g.lines.append(line)
        if available:
            g.total_qty += line.qty
    gl = list(groups.values())
    return CartOut(
        groups=gl, count=sum(len(g.lines) for g in gl), sellers=len(gl), total_qty=sum(g.total_qty for g in gl)
    )


@buyer_router.get("/cart", response_model=CartOut)
async def get_cart(user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    return await build_cart(db, user)


@buyer_router.put("/cart/{product_id}", response_model=CartOut)
async def put_cart(
    product_id: uuid.UUID, body: CartQtyIn, user: User = Depends(buyer), db: AsyncSession = Depends(get_db)
):
    p = await db.scalar(visible_products().where(Product.id == product_id))
    if p is None:
        raise err(404, "product_not_found")
    qty = min(body.qty, p.qty)
    edges = {f: v for f in EDGE_FIELDS if (v := getattr(body, f)) is not None}
    # a new draft line starts with the seller's edges; the buyer can change them
    initial = {f: getattr(p, f) for f in EDGE_FIELDS} | edges
    stmt = insert(CartItem).values(buyer_id=user.id, product_id=p.id, qty=qty, **initial)
    stmt = stmt.on_conflict_do_update(constraint="uq_cart_buyer_product", set_={"qty": qty, **edges})
    await db.execute(stmt)
    await db.commit()
    return await build_cart(db, user)


@buyer_router.delete("/cart/{product_id}", response_model=CartOut)
async def remove_cart(product_id: uuid.UUID, user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    await db.execute(delete(CartItem).where(CartItem.buyer_id == user.id, CartItem.product_id == product_id))
    await db.commit()
    return await build_cart(db, user)


@buyer_router.delete("/cart", response_model=CartOut)
async def clear_cart(user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    await db.execute(delete(CartItem).where(CartItem.buyer_id == user.id))
    await db.commit()
    return await build_cart(db, user)


@buyer_router.get("/cart/export.xlsx")
async def export_cart(user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    cart = await build_cart(db, user)
    groups = []
    for g in cart.groups:
        s = await db.get(User, g.seller_id)
        groups.append(
            {
                "seller": party(s, contacts=False).model_dump(),
                "items": [
                    {
                        "material": ln.material,
                        "width_mm": ln.width_mm,
                        "length_mm": ln.length_mm,
                        "qty": ln.qty,
                        **{f: getattr(ln, f) for f in EDGE_FIELDS},
                    }
                    for ln in g.lines
                    if ln.available
                ],
            }
        )
    data = requests_xlsx.draft(user.locale, party(user).model_dump(), groups)
    return Response(
        data, media_type=XLSX_MEDIA, headers=xlsx_response_headers(f"zayavka-chernovik-{date.today().isoformat()}.xlsx")
    )


@buyer_router.post("/cart/submit", response_model=SubmitOut)
async def submit(body: SubmitIn, user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    """One transaction: one request per seller, items snapshotted, draft cleared."""
    rows = (
        await db.execute(
            select(CartItem, Product, User)
            .join(Product, Product.id == CartItem.product_id)
            .join(User, User.id == Product.seller_id)
            .where(CartItem.buyer_id == user.id)
            .with_for_update(of=[CartItem, Product])
        )
    ).all()
    if not rows:
        raise err(400, "cart_empty")
    problems = []
    for ci, p, s in rows:
        if p.is_hidden or not has_active_access(s):
            problems.append({"product_id": str(p.id), "code": "unavailable"})
        elif ci.qty < 1 or ci.qty > p.qty:
            problems.append({"product_id": str(p.id), "code": "qty_exceeds_stock", "stock": p.qty})
    if problems:
        raise err(409, "cart_invalid", items=problems)
    comment = body.comment.strip()
    created: list[Request] = []
    by_seller: dict[uuid.UUID, list[tuple[CartItem, Product]]] = {}
    for ci, p, s in rows:
        by_seller.setdefault(s.id, []).append((ci, p))
    for seller_id, lines in by_seller.items():
        r = Request(buyer_id=user.id, seller_id=seller_id, status="new", comment=comment)
        db.add(r)
        await db.flush()
        for ci, p in lines:
            db.add(
                RequestItem(
                    request_id=r.id,
                    product_id=p.id,
                    material=p.material,
                    width_mm=p.width_mm,
                    length_mm=p.length_mm,
                    qty_requested=ci.qty,
                    **{f: getattr(ci, f) for f in EDGE_FIELDS},
                )
            )
        audit(db, user.id, "request.create", f"request:{r.id}", {"seller_id": str(seller_id)})
        created.append(r)
    await db.execute(delete(CartItem).where(CartItem.buyer_id == user.id))
    await db.commit()
    out = []
    for r in created:
        await db.refresh(r)
        out.append(await detail(db, r, as_role="buyer"))
    return SubmitOut(requests=out)


# ---- Мебельщик's own cutting list: save → choose city and ЛДСП центр → send -----------------


def _draft_out(d: OrderDraft | None) -> OrderDraftOut:
    if d is None:
        return OrderDraftOut(lines=[], comment="", updated_at=None)
    return OrderDraftOut(lines=[OrderLine(**ln) for ln in d.lines], comment=d.comment, updated_at=d.updated_at)


@buyer_router.get("/order", response_model=OrderDraftOut)
async def get_order(user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    return _draft_out(await db.get(OrderDraft, user.id))


@buyer_router.get("/order/export.xlsx")
async def export_order(user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    d = _draft_out(await db.get(OrderDraft, user.id))
    items = [
        {
            "length_mm": ln.length_mm,
            "width_mm": ln.width_mm,
            "qty": ln.qty,
            **{f: getattr(ln, f) for f in EDGE_FIELDS},
        }
        for ln in d.lines
    ]
    data = requests_xlsx.order_draft(user.locale, party(user).model_dump(), items, d.comment)
    return Response(data, media_type=XLSX_MEDIA, headers=xlsx_response_headers(_filename("chernovik")))


@buyer_router.put("/order", response_model=OrderDraftOut)
async def save_order(body: OrderDraftIn, user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    lines = [ln.model_dump(mode="json") for ln in body.lines]
    stmt = insert(OrderDraft).values(buyer_id=user.id, lines=lines, comment=body.comment.strip(), updated_at=utcnow())
    stmt = stmt.on_conflict_do_update(
        index_elements=[OrderDraft.buyer_id],
        set_={"lines": stmt.excluded.lines, "comment": stmt.excluded.comment, "updated_at": stmt.excluded.updated_at},
    )
    await db.execute(stmt)
    await db.commit()
    return _draft_out(await db.get(OrderDraft, user.id, populate_existing=True))


async def _active_centers(db: AsyncSession) -> list[User]:
    sellers = (
        await db.scalars(
            select(User)
            .where(User.role == "seller", User.is_blocked.is_(False), User.phone_verified_at.is_not(None))
            .order_by(User.city, User.name)
        )
    ).all()
    return [s for s in sellers if has_active_access(s)]


@buyer_router.get("/centers", response_model=list[Center])
async def centers(user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    """ЛДСП центры (active sellers) grouped on the client by city."""
    return [Center(id=s.id, name=s.name, city=s.city) for s in await _active_centers(db)]


@buyer_router.post("/order/submit", response_model=RequestDetail)
async def submit_order(body: OrderSubmitIn, user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    """Saved cutting list → one request to the chosen ЛДСП центр; the list is cleared."""
    d = await db.scalar(select(OrderDraft).where(OrderDraft.buyer_id == user.id).with_for_update())
    if d is None or not d.lines:
        raise err(400, "order_empty")
    s = await db.get(User, body.seller_id)
    if s is None or s.role != "seller" or not has_active_access(s):
        raise err(404, "center_not_found")
    lines = [OrderLine(**ln) for ln in d.lines]
    r = Request(buyer_id=user.id, seller_id=s.id, status="new", comment=d.comment)
    db.add(r)
    await db.flush()
    for ln in lines:
        db.add(
            RequestItem(
                request_id=r.id,
                product_id=None,
                material="",
                length_mm=ln.length_mm,
                width_mm=ln.width_mm,
                qty_requested=ln.qty,
                **{f: getattr(ln, f) for f in EDGE_FIELDS},
            )
        )
    audit(db, user.id, "request.create", f"request:{r.id}", {"seller_id": str(s.id), "kind": "order"})
    d.lines = []
    d.comment = ""
    d.updated_at = utcnow()
    await db.commit()
    await db.refresh(r)
    return await detail(db, r, as_role="buyer")


# ---- buyer: my requests ----------------------------------------------------------------------


async def _xlsx_dicts(db: AsyncSession, reqs: list[RequestDetail], me: User, as_role: str) -> list[dict]:
    out = []
    for d in reqs:
        out.append(
            {
                "number": d.number,
                "created_at": d.created_at,
                "status": d.status,
                "comment": d.comment,
                "counterpart": d.counterpart.model_dump(),
                "buyer": party(me).model_dump() if as_role == "buyer" else d.counterpart.model_dump(),
                "seller": d.counterpart.model_dump() if as_role == "buyer" else party(me).model_dump(),
                "items": [
                    {
                        "material": i.material,
                        "width_mm": i.width_mm,
                        "length_mm": i.length_mm,
                        "qty": i.qty_requested,
                        **{f: getattr(i, f) for f in EDGE_FIELDS},
                    }
                    for i in d.items
                ],
            }
        )
    return out


async def _export_list(db: AsyncSession, user: User, as_role: str, status: str | None) -> Response:
    briefs, _ = await list_requests(db, as_role=as_role, user=user, status=status)
    details = []
    for b in briefs:
        r = await db.get(Request, b.id)
        details.append(await detail(db, r, as_role=as_role))
    data = requests_xlsx.request_list(user.locale, await _xlsx_dicts(db, details, user, as_role), viewer_role=as_role)
    return Response(
        data, media_type=XLSX_MEDIA, headers=xlsx_response_headers(f"zayavki-{date.today().isoformat()}.xlsx")
    )


async def _export_one(db: AsyncSession, user: User, as_role: str, request_id: uuid.UUID) -> Response:
    r = await get_owned(db, request_id, as_role=as_role, user=user)
    if r is None:
        raise err(404, "request_not_found")
    d = await detail(db, r, as_role=as_role)
    data = requests_xlsx.single_request(user.locale, (await _xlsx_dicts(db, [d], user, as_role))[0])
    return Response(
        data, media_type=XLSX_MEDIA, headers=xlsx_response_headers(_filename(r.number, r.created_at.date()))
    )


@buyer_router.get("/requests", response_model=RequestList)
async def my_requests(status: Status | None = None, user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    items, counts = await list_requests(db, as_role="buyer", user=user, status=status)
    return RequestList(items=items, counts=counts)


@buyer_router.get("/requests/export.xlsx")
async def my_requests_xlsx(
    status: Status | None = None, user: User = Depends(buyer), db: AsyncSession = Depends(get_db)
):
    return await _export_list(db, user, "buyer", status)


@buyer_router.get("/requests/{request_id}", response_model=RequestDetail)
async def my_request(request_id: uuid.UUID, user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    r = await get_owned(db, request_id, as_role="buyer", user=user)
    if r is None:
        raise err(404, "request_not_found")
    return await detail(db, r, as_role="buyer")


@buyer_router.get("/requests/{request_id}/export.xlsx")
async def my_request_xlsx(request_id: uuid.UUID, user: User = Depends(buyer), db: AsyncSession = Depends(get_db)):
    return await _export_one(db, user, "buyer", request_id)


# ---- seller: incoming requests ---------------------------------------------------------------


@seller_router.get("", response_model=RequestList)
async def incoming(status: Status | None = None, user: User = Depends(seller), db: AsyncSession = Depends(get_db)):
    items, counts = await list_requests(db, as_role="seller", user=user, status=status)
    return RequestList(items=items, counts=counts)


@seller_router.get("/export.xlsx")
async def incoming_xlsx(
    status: Status | None = Query(default=None), user: User = Depends(seller), db: AsyncSession = Depends(get_db)
):
    return await _export_list(db, user, "seller", status)


@seller_router.get("/{request_id}", response_model=RequestDetail)
async def incoming_one(request_id: uuid.UUID, user: User = Depends(seller), db: AsyncSession = Depends(get_db)):
    r = await get_owned(db, request_id, as_role="seller", user=user)
    if r is None:
        raise err(404, "request_not_found")
    return await detail(db, r, as_role="seller")


@seller_router.get("/{request_id}/export.xlsx")
async def incoming_one_xlsx(request_id: uuid.UUID, user: User = Depends(seller), db: AsyncSession = Depends(get_db)):
    return await _export_one(db, user, "seller", request_id)


@seller_router.patch("/{request_id}/status", response_model=RequestDetail)
async def set_status(
    request_id: uuid.UUID, body: StatusIn, user: User = Depends(seller), db: AsyncSession = Depends(get_db)
):
    r = await get_owned(db, request_id, as_role="seller", user=user, lock=True)
    if r is None:
        raise err(404, "request_not_found")
    if body.status not in TRANSITIONS[r.status]:
        raise err(409, "bad_transition", current=r.status)
    old = r.status
    r.status = body.status
    r.updated_at = utcnow()
    audit(db, user.id, "request.status", f"request:{r.id}", {"from": old, "to": body.status, "number": r.number})
    await db.commit()
    return await detail(db, r, as_role="seller")


@seller_router.get("/{request_id}/saw.{fmt}")
async def incoming_one_saw(
    request_id: uuid.UUID,
    fmt: Literal["xls", "xlsx", "csv"],
    user: User = Depends(seller),
    db: AsyncSession = Depends(get_db),
):
    """Файл для станка (GibLab, Базис-Раскрой): only the parts table, ready to import."""
    r = await get_owned(db, request_id, as_role="seller", user=user)
    if r is None:
        raise err(404, "request_not_found")
    d = await detail(db, r, as_role="seller")
    items = (await _xlsx_dicts(db, [d], user, "seller"))[0]["items"]
    name = f"giblab-{r.number}-{r.created_at.date().isoformat()}.{fmt}"
    if fmt == "xls":
        return Response(
            saw_xls(items, r.number), media_type="application/vnd.ms-excel", headers=xlsx_response_headers(name)
        )
    if fmt == "xlsx":
        return Response(saw_xlsx(items, r.number), media_type=XLSX_MEDIA, headers=xlsx_response_headers(name))
    return Response(
        saw_csv(items, r.number), media_type="text/csv; charset=windows-1251", headers=xlsx_response_headers(name)
    )
