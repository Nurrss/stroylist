import uuid
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import String, and_, exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.catalog.models import Complaint
from app.core.config import settings
from app.core.db import get_db, utcnow
from app.core.deps import require_active_access
from app.core.errors import err
from app.core.ratelimit import limiter
from app.products.models import Product
from app.requests.models import CartItem
from app.users.models import PhoneReveal, User

router = APIRouter(prefix="/api/catalog", tags=["catalog"])
buyer = require_active_access("buyer")
PAGE_SIZE = 50


def seller_active_clause():
    """SQL version of has_active_access() for sellers."""
    now = utcnow()
    return and_(
        User.role == "seller",
        User.is_blocked.is_(False),
        User.phone_verified_at.is_not(None),
        or_(User.trial_ends_at > now, User.access_until > now),
    )


def visible_products():
    return (
        select(Product)
        .join(User, User.id == Product.seller_id)
        .where(Product.is_hidden.is_(False), Product.qty > 0, seller_active_clause())
    )


class SellerBrief(BaseModel):
    id: uuid.UUID
    name: str


class CatalogItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    material: str
    width_mm: Decimal
    length_mm: Decimal
    thickness_mm: Decimal
    qty: int
    price_kzt: int
    city: str
    note: str
    updated_at: datetime
    seller: SellerBrief
    in_cart: bool


class Facet(BaseModel):
    value: str
    count: int


class CatalogOut(BaseModel):
    items: list[CatalogItem]
    total: int
    page: int
    pages: int
    page_size: int
    cities: list[Facet]
    materials: list[Facet]
    thicknesses: list[Decimal]


def _esc(s: str) -> str:
    return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _filters(stmt, *, cities, material, w_min, w_max, l_min, l_max, thickness, q, skip_city=False, skip_material=False):
    if cities and not skip_city:
        stmt = stmt.where(Product.city.in_(cities))
    if material and not skip_material:
        # material categories from the filter: "ЛДСП" matches "ЛДСП Cherry", "ЛДСП Bkwalnut"…
        stmt = stmt.where(or_(*[Product.material.ilike(f"{_esc(m.strip())}%", escape="\\") for m in material]))
    if q:
        for word in q.split()[:6]:
            like = f"%{_esc(word)}%"
            stmt = stmt.where(
                or_(
                    Product.material.ilike(like, escape="\\"),
                    Product.note.ilike(like, escape="\\"),
                    User.name.ilike(like, escape="\\"),
                    func.cast(Product.thickness_mm, String).like(like),
                )
            )
    if w_min is not None:
        stmt = stmt.where(Product.width_mm >= w_min)
    if w_max is not None:
        stmt = stmt.where(Product.width_mm <= w_max)
    if l_min is not None:
        stmt = stmt.where(Product.length_mm >= l_min)
    if l_max is not None:
        stmt = stmt.where(Product.length_mm <= l_max)
    if thickness:
        stmt = stmt.where(Product.thickness_mm.in_(thickness))
    return stmt


@router.get("", response_model=CatalogOut)
async def catalog(
    city: list[str] = Query(default=[]),
    mat: list[str] = Query(default=[], max_length=20),
    q: str | None = Query(default=None, max_length=120),
    w_min: Decimal | None = Query(default=None, ge=0, le=10000),
    w_max: Decimal | None = Query(default=None, ge=0, le=10000),
    l_min: Decimal | None = Query(default=None, ge=0, le=10000),
    l_max: Decimal | None = Query(default=None, ge=0, le=10000),
    t: list[Decimal] = Query(default=[]),
    sort: Literal["new", "cheap", "qty"] = "new",
    page: int = Query(default=1, ge=1, le=10000),
    user: User = Depends(buyer),
    db: AsyncSession = Depends(get_db),
):
    f = dict(
        cities=city,
        material=[m for m in mat if m.strip()][:20],
        w_min=w_min,
        w_max=w_max,
        l_min=l_min,
        l_max=l_max,
        thickness=t,
        q=q,
    )
    base = _filters(visible_products(), **f)
    total = await db.scalar(select(func.count()).select_from(base.subquery())) or 0
    order = {
        "new": [Product.updated_at.desc()],
        "cheap": [Product.price_kzt.asc()],
        "qty": [Product.qty.desc()],
    }[sort]
    in_cart = exists().where(CartItem.buyer_id == user.id, CartItem.product_id == Product.id)
    stmt = (
        base.add_columns(User.name, in_cart.label("in_cart"))
        .order_by(*order, Product.id)
        .offset((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
    )
    rows = (await db.execute(stmt)).all()
    items = [
        CatalogItem(
            id=p.id,
            material=p.material,
            width_mm=p.width_mm,
            length_mm=p.length_mm,
            thickness_mm=p.thickness_mm,
            qty=p.qty,
            price_kzt=p.price_kzt,
            city=p.city,
            note=p.note,
            updated_at=p.updated_at,
            seller=SellerBrief(id=p.seller_id, name=name),
            in_cart=bool(ic),
        )
        for p, name, ic in rows
    ]
    # facets: city counts ignore the city filter itself (so other cities stay selectable)
    city_q = _filters(visible_products(), skip_city=True, **f).subquery()
    cities = (
        await db.execute(select(city_q.c.city, func.count()).group_by(city_q.c.city).order_by(func.count().desc()))
    ).all()
    mat_q = _filters(visible_products(), skip_material=True, **f).subquery()
    cat = func.split_part(mat_q.c.material, " ", 1)  # category = first word: "ЛДСП Cherry" → "ЛДСП"
    mats = (await db.execute(select(cat, func.count()).group_by(cat).order_by(func.count().desc()).limit(30))).all()
    th_q = visible_products().subquery()
    ths = (await db.scalars(select(th_q.c.thickness_mm).distinct().order_by(th_q.c.thickness_mm))).all()
    return CatalogOut(
        items=items,
        total=total,
        page=page,
        pages=max(1, -(-total // PAGE_SIZE)),
        page_size=PAGE_SIZE,
        cities=[Facet(value=c, count=n) for c, n in cities],
        materials=[Facet(value=m, count=n) for m, n in mats],
        thicknesses=list(ths),
    )


class PhoneOut(BaseModel):
    phone: str
    whatsapp: str
    remaining: int


@router.post("/products/{product_id}/phone", response_model=PhoneOut)
@limiter.limit("60/minute")
async def reveal_phone(
    request: Request, product_id: uuid.UUID, user: User = Depends(buyer), db: AsyncSession = Depends(get_db)
):
    row = (await db.execute(visible_products().add_columns(User.phone).where(Product.id == product_id))).first()
    if row is None:
        raise err(404, "product_not_found")
    product, phone = row
    since = utcnow() - timedelta(days=1)
    # Lock the user row so parallel requests can't overshoot the daily limit
    await db.execute(select(User.id).where(User.id == user.id).with_for_update())
    seller_seen = await db.scalar(
        select(func.count())
        .select_from(PhoneReveal)
        .join(Product, Product.id == PhoneReveal.product_id)
        .where(PhoneReveal.user_id == user.id, PhoneReveal.created_at > since, Product.seller_id == product.seller_id)
    )
    used = (
        await db.scalar(
            select(func.count())
            .select_from(PhoneReveal)
            .where(PhoneReveal.user_id == user.id, PhoneReveal.created_at > since)
        )
        or 0
    )
    if not seller_seen:
        if used >= settings.phone_reveal_daily_limit:
            raise err(429, "phone_limit", limit=settings.phone_reveal_daily_limit)
        db.add(PhoneReveal(user_id=user.id, product_id=product.id))
        used += 1
    await db.commit()
    return PhoneOut(
        phone=phone,
        whatsapp=f"https://wa.me/{phone.lstrip('+')}",
        remaining=max(0, settings.phone_reveal_daily_limit - used),
    )


class ComplaintIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    reason: Literal["wrong_price", "out_of_stock", "fraud", "other"]
    text: str = Field(default="", max_length=1000)


@router.post("/products/{product_id}/complaints", status_code=201)
@limiter.limit("20/hour")
async def complain(
    request: Request,
    product_id: uuid.UUID,
    body: ComplaintIn,
    user: User = Depends(buyer),
    db: AsyncSession = Depends(get_db),
):
    exists_ = await db.scalar(select(Product.id).where(Product.id == product_id, Product.is_hidden.is_(False)))
    if not exists_:
        raise err(404, "product_not_found")
    db.add(Complaint(reporter_id=user.id, product_id=product_id, reason=body.reason, text=body.text.strip()))
    await db.commit()
    return {"ok": True}
