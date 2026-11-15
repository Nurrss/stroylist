import json
import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.db import get_db
from app.core.deps import current_user, require_role
from app.core.errors import err
from app.core.ratelimit import limiter
from app.payments.models import Payment
from app.payments.provider import MockPaymentProvider, get_provider
from app.payments.service import process_event
from app.users.models import User
from app.users.service import plan_price

router = APIRouter(prefix="/api/payments", tags=["payments"])


class CreateIn(BaseModel):
    # plan/amount are never taken from the client
    locale: Literal["kk", "ru", "en"] | None = None


class CreateOut(BaseModel):
    payment_id: uuid.UUID
    redirect_url: str | None
    widget_params: dict | None


class PaymentOut(BaseModel):
    id: uuid.UUID
    plan: str
    amount_kzt: int
    status: str
    provider: str
    provider_payment_id: str
    created_at: datetime
    paid_at: datetime | None
    access_until: datetime | None
    receipt_to: str


@router.post("", response_model=CreateOut)
@limiter.limit("20/hour")
async def create(
    request: Request,
    body: CreateIn | None = None,
    user: User = Depends(require_role("seller", "buyer")),
    db: AsyncSession = Depends(get_db),
):
    provider = get_provider()
    plan = user.role  # plan always follows the role; the client cannot choose the price
    payment = Payment(
        user_id=user.id,
        provider=provider.name,
        provider_payment_id=f"{provider.name}_{uuid.uuid4().hex}",
        plan=plan,
        amount_kzt=plan_price(plan),
        status="pending",
        raw={},
    )
    db.add(payment)
    await db.flush()
    res = await provider.create_payment(user, plan, payment, (body.locale if body else None) or user.locale)
    await db.commit()
    return CreateOut(payment_id=payment.id, redirect_url=res.redirect_url, widget_params=res.widget_params)


async def _own_payment(
    db: AsyncSession, user: User, *, pid: uuid.UUID | None = None, provider_pid: str | None = None
) -> Payment:
    stmt = select(Payment).where(Payment.user_id == user.id)
    stmt = stmt.where(Payment.id == pid) if pid else stmt.where(Payment.provider_payment_id == provider_pid)
    p = await db.scalar(stmt)
    if p is None:
        raise err(404, "payment_not_found")
    return p


def _out(p: Payment, user: User) -> PaymentOut:
    return PaymentOut(
        id=p.id,
        plan=p.plan,
        amount_kzt=p.amount_kzt,
        status=p.status,
        provider=p.provider,
        provider_payment_id=p.provider_payment_id,
        created_at=p.created_at,
        paid_at=p.paid_at,
        access_until=user.access_until,
        receipt_to=user.email or user.phone,
    )


@router.get("/by-provider/{provider_pid}", response_model=PaymentOut)
async def get_by_provider(provider_pid: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return _out(await _own_payment(db, user, provider_pid=provider_pid), user)


@router.get("/{payment_id}", response_model=PaymentOut)
async def get_one(payment_id: uuid.UUID, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return _out(await _own_payment(db, user, pid=payment_id), user)


@router.post("/webhook/{provider_name}")
async def webhook(provider_name: str, request: Request, db: AsyncSession = Depends(get_db)):
    """Subscription is switched on ONLY here, after the signature is verified."""
    provider = get_provider(provider_name)
    event = await provider.verify_webhook(request)
    p = await process_event(db, provider.name, event)
    return {"ok": True, "status": p.status}


class SimulateIn(BaseModel):
    result: Literal["paid", "failed"]


@router.post("/mock/{provider_pid}/simulate")
async def mock_simulate(
    provider_pid: str, body: SimulateIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)
):
    """Plays the role of the payment provider on the mock page: signs a webhook and delivers it."""
    if settings.env == "prod" or settings.payment_provider != "mock":
        raise err(404, "not_found")
    payment = await _own_payment(db, user, provider_pid=provider_pid)
    provider = get_provider("mock")
    assert isinstance(provider, MockPaymentProvider)
    raw = json.dumps(
        {"payment_id": payment.provider_payment_id, "status": body.result, "amount": payment.amount_kzt}
    ).encode()
    event = provider.verify_raw(raw, provider.sign(raw))
    p = await process_event(db, provider.name, event)
    return {"ok": True, "status": p.status, "payment_id": str(p.id)}
