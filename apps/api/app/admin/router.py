import uuid
from datetime import UTC, datetime
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.admin.models import AuditLog
from app.auth.service import revoke_all
from app.catalog.models import Complaint
from app.core.audit import audit
from app.core.db import get_db, utcnow
from app.core.deps import require_admin
from app.core.errors import err
from app.payments.models import Payment
from app.payments.service import extend_access
from app.products.models import Product
from app.users.models import User
from app.users.service import user_status

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])
ALMATY = ZoneInfo("Asia/Almaty")


class AdminUser(BaseModel):
    id: uuid.UUID
    role: str
    name: str
    phone: str
    email: str | None
    city: str
    status: str
    trial_ends_at: datetime | None
    access_until: datetime | None
    created_at: datetime
    products: int = 0


class UsersPage(BaseModel):
    items: list[AdminUser]
    total: int
    counts: dict[str, int]


def _status_clause(status: str):
    now = utcnow()
    return {
        "blocked": User.is_blocked.is_(True),
        "active": and_(User.is_blocked.is_(False), User.access_until > now),
        "trial": and_(
            User.is_blocked.is_(False),
            or_(User.access_until.is_(None), User.access_until <= now),
            User.trial_ends_at > now,
        ),
        "expired": and_(
            User.is_blocked.is_(False),
            User.phone_verified_at.is_not(None),
            or_(User.access_until.is_(None), User.access_until <= now),
            or_(User.trial_ends_at.is_(None), User.trial_ends_at <= now),
        ),
    }[status]


@router.get("/users", response_model=UsersPage)
async def users(
    q: str | None = Query(default=None, max_length=100),
    role: Literal["seller", "buyer", "admin"] | None = None,
    status: Literal["trial", "active", "expired", "blocked"] | None = None,
    page: int = Query(default=1, ge=1),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(User)
    if q:
        like = f"%{q.strip()}%"
        digits = "".join(ch for ch in q if ch.isdigit())
        conds = [User.name.ilike(like), User.email.ilike(like)]
        if digits:
            conds.append(User.phone.like(f"%{digits}%"))
        stmt = stmt.where(or_(*conds))
    if role:
        stmt = stmt.where(User.role == role)
    base_for_counts = stmt
    if status:
        stmt = stmt.where(_status_clause(status))
    total = await db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = (await db.scalars(stmt.order_by(User.created_at.desc()).offset((page - 1) * 50).limit(50))).all()
    pcount = (
        dict(
            (
                await db.execute(
                    select(Product.seller_id, func.count())
                    .where(Product.seller_id.in_([u.id for u in rows]))
                    .group_by(Product.seller_id)
                )
            ).all()
        )
        if rows
        else {}
    )
    counts = {}
    for s in ("trial", "active", "expired", "blocked"):
        counts[s] = (
            await db.scalar(select(func.count()).select_from(base_for_counts.where(_status_clause(s)).subquery())) or 0
        )
    counts["all"] = await db.scalar(select(func.count()).select_from(base_for_counts.subquery())) or 0
    items = [
        AdminUser(
            id=u.id,
            role=u.role,
            name=u.name,
            phone=u.phone,
            email=u.email,
            city=u.city,
            status=user_status(u),
            trial_ends_at=u.trial_ends_at,
            access_until=u.access_until,
            created_at=u.created_at,
            products=pcount.get(u.id, 0),
        )
        for u in rows
    ]
    return UsersPage(items=items, total=total, counts=counts)


async def _user(db: AsyncSession, user_id: uuid.UUID) -> User:
    u = await db.scalar(select(User).where(User.id == user_id).with_for_update())
    if u is None:
        raise err(404, "user_not_found")
    return u


@router.post("/users/{user_id}/extend", response_model=AdminUser)
async def extend(user_id: uuid.UUID, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    u = await _user(db, user_id)
    if u.role == "admin":
        raise err(400, "not_applicable")
    extend_access(u)
    p = Payment(
        user_id=u.id,
        provider="manual",
        provider_payment_id=f"manual_{uuid.uuid4().hex}",
        plan=u.role,
        amount_kzt=0,
        status="paid",
        paid_at=utcnow(),
        raw={"by": str(admin.id)},
    )
    db.add(p)
    audit(db, admin.id, "user.extend", f"user:{u.id}", {"access_until": u.access_until.isoformat()})
    await db.commit()
    return AdminUser(
        id=u.id,
        role=u.role,
        name=u.name,
        phone=u.phone,
        email=u.email,
        city=u.city,
        status=user_status(u),
        trial_ends_at=u.trial_ends_at,
        access_until=u.access_until,
        created_at=u.created_at,
    )


class BlockIn(BaseModel):
    blocked: bool


@router.post("/users/{user_id}/block", response_model=AdminUser)
async def block(
    user_id: uuid.UUID, body: BlockIn, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    u = await _user(db, user_id)
    if u.id == admin.id:
        raise err(400, "cannot_block_self")
    u.is_blocked = body.blocked
    if body.blocked:
        await revoke_all(db, u.id)
    audit(db, admin.id, "user.block" if body.blocked else "user.unblock", f"user:{u.id}", {})
    await db.commit()
    return AdminUser(
        id=u.id,
        role=u.role,
        name=u.name,
        phone=u.phone,
        email=u.email,
        city=u.city,
        status=user_status(u),
        trial_ends_at=u.trial_ends_at,
        access_until=u.access_until,
        created_at=u.created_at,
    )


class AdminPayment(BaseModel):
    id: uuid.UUID
    created_at: datetime
    paid_at: datetime | None
    user_id: uuid.UUID
    user_name: str
    user_phone: str
    plan: str
    amount_kzt: int
    status: str
    provider: str
    provider_payment_id: str


class PaymentsPage(BaseModel):
    items: list[AdminPayment]
    total: int
    kpi: dict[str, int]
    month: str


def _month_bounds(month: str | None) -> tuple[datetime, datetime, str]:
    now = datetime.now(ALMATY)
    if month:
        try:
            y, m = (int(x) for x in month.split("-"))
            start = datetime(y, m, 1, tzinfo=ALMATY)
        except ValueError:
            raise err(422, "bad_month")
    else:
        start = datetime(now.year, now.month, 1, tzinfo=ALMATY)
    end = datetime(start.year + (start.month // 12), start.month % 12 + 1, 1, tzinfo=ALMATY)
    return start.astimezone(UTC), end.astimezone(UTC), f"{start.year:04d}-{start.month:02d}"


@router.get("/payments", response_model=PaymentsPage)
async def payments(
    month: str | None = None,
    status: Literal["pending", "paid", "refunded", "failed"] | None = None,
    q: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1),
    db: AsyncSession = Depends(get_db),
):
    start, end, label = _month_bounds(month)
    stmt = (
        select(Payment, User)
        .join(User, User.id == Payment.user_id)
        .where(Payment.created_at >= start, Payment.created_at < end)
    )
    if status:
        stmt = stmt.where(Payment.status == status)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.name.ilike(like), User.phone.ilike(like), Payment.provider_payment_id.ilike(like)))
    total = await db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = (await db.execute(stmt.order_by(Payment.created_at.desc()).offset((page - 1) * 50).limit(50))).all()
    month_q = select(Payment).where(Payment.created_at >= start, Payment.created_at < end).subquery()

    async def s(*conds) -> int:
        return int(await db.scalar(select(func.coalesce(func.sum(month_q.c.amount_kzt), 0)).where(*conds)) or 0)

    async def c(*conds) -> int:
        return int(await db.scalar(select(func.count()).select_from(month_q).where(*conds)) or 0)

    kpi = {
        "revenue": await s(month_q.c.status == "paid"),
        "seller_revenue": await s(month_q.c.status == "paid", month_q.c.plan == "seller"),
        "buyer_revenue": await s(month_q.c.status == "paid", month_q.c.plan == "buyer"),
        "seller_count": await c(month_q.c.status == "paid", month_q.c.plan == "seller", month_q.c.amount_kzt > 0),
        "buyer_count": await c(month_q.c.status == "paid", month_q.c.plan == "buyer", month_q.c.amount_kzt > 0),
        "refunds": await s(month_q.c.status == "refunded"),
        "refund_count": await c(month_q.c.status == "refunded"),
        "paid_count": await c(month_q.c.status == "paid"),
    }
    items = [
        AdminPayment(
            id=p.id,
            created_at=p.created_at,
            paid_at=p.paid_at,
            user_id=u.id,
            user_name=u.name,
            user_phone=u.phone,
            plan=p.plan,
            amount_kzt=p.amount_kzt,
            status=p.status,
            provider=p.provider,
            provider_payment_id=p.provider_payment_id,
        )
        for p, u in rows
    ]
    return PaymentsPage(items=items, total=total, kpi=kpi, month=label)


class AdminComplaint(BaseModel):
    id: uuid.UUID
    reason: str
    text: str
    status: str
    created_at: datetime
    product_id: uuid.UUID
    product: str
    product_hidden: bool
    seller_id: uuid.UUID
    seller_name: str
    reporter_id: uuid.UUID
    reporter_name: str


class ComplaintsPage(BaseModel):
    items: list[AdminComplaint]
    counts: dict[str, int]


@router.get("/complaints", response_model=ComplaintsPage)
async def complaints(
    status: Literal["open", "resolved", "rejected"] | None = "open", db: AsyncSession = Depends(get_db)
):
    seller_u = aliased(User)
    rep_u = aliased(User)
    stmt = (
        select(Complaint, Product, seller_u, rep_u)
        .join(Product, Product.id == Complaint.product_id)
        .join(seller_u, seller_u.id == Product.seller_id)
        .join(rep_u, rep_u.id == Complaint.reporter_id)
        .order_by(Complaint.created_at.desc())
        .limit(200)
    )
    if status:
        stmt = stmt.where(Complaint.status == status)
    rows = (await db.execute(stmt)).all()
    items = [
        AdminComplaint(
            id=c.id,
            reason=c.reason,
            text=c.text,
            status=c.status,
            created_at=c.created_at,
            product_id=p.id,
            product=f"{p.material} {p.width_mm:g}×{p.length_mm:g}×{p.thickness_mm:g}",
            product_hidden=p.is_hidden,
            seller_id=s.id,
            seller_name=s.name,
            reporter_id=r.id,
            reporter_name=r.name,
        )
        for c, p, s, r in rows
    ]
    counts = dict((await db.execute(select(Complaint.status, func.count()).group_by(Complaint.status))).all())
    return ComplaintsPage(items=items, counts={k: int(counts.get(k, 0)) for k in ("open", "resolved", "rejected")})


async def _complaint(db: AsyncSession, cid: uuid.UUID) -> Complaint:
    c = await db.scalar(select(Complaint).where(Complaint.id == cid).with_for_update())
    if c is None:
        raise err(404, "complaint_not_found")
    return c


@router.post("/complaints/{complaint_id}/hide")
async def hide_product(
    complaint_id: uuid.UUID, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    c = await _complaint(db, complaint_id)
    p = await db.get(Product, c.product_id)
    p.is_hidden = True
    c.status = "resolved"
    audit(db, admin.id, "product.hide", f"product:{p.id}", {"complaint_id": str(c.id)})
    await db.commit()
    return {"ok": True}


@router.post("/complaints/{complaint_id}/reject")
async def reject_complaint(
    complaint_id: uuid.UUID, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    c = await _complaint(db, complaint_id)
    c.status = "rejected"
    audit(db, admin.id, "complaint.reject", f"complaint:{c.id}", {})
    await db.commit()
    return {"ok": True}


@router.post("/products/{product_id}/unhide")
async def unhide_product(
    product_id: uuid.UUID, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    p = await db.get(Product, product_id)
    if p is None:
        raise err(404, "product_not_found")
    p.is_hidden = False
    audit(db, admin.id, "product.unhide", f"product:{p.id}", {})
    await db.commit()
    return {"ok": True}


class AuditOut(BaseModel):
    id: int
    actor_id: uuid.UUID | None
    actor_name: str | None
    action: str
    target: str
    data: dict
    created_at: datetime


@router.get("/audit", response_model=list[AuditOut])
async def audit_list(limit: int = Query(default=100, le=500), db: AsyncSession = Depends(get_db)):
    rows = (
        await db.execute(
            select(AuditLog, User.name)
            .outerjoin(User, User.id == AuditLog.actor_id)
            .order_by(AuditLog.created_at.desc())
            .limit(limit)
        )
    ).all()
    return [
        AuditOut(
            id=a.id,
            actor_id=a.actor_id,
            actor_name=n,
            action=a.action,
            target=a.target,
            data=a.data,
            created_at=a.created_at,
        )
        for a, n in rows
    ]
