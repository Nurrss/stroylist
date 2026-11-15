from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import audit
from app.core.config import settings
from app.core.db import utcnow
from app.core.errors import err
from app.payments.models import Payment
from app.payments.provider import PaymentEvent
from app.users.models import User


def extend_access(user: User) -> None:
    now = utcnow()
    base = user.access_until if user.access_until and user.access_until > now else now
    user.access_until = base + timedelta(days=settings.period_days)


async def process_event(db: AsyncSession, provider: str, event: PaymentEvent) -> Payment:
    """Idempotent: the payment row is locked; a payment already 'paid' is never applied twice."""
    payment = await db.scalar(
        select(Payment)
        .where(Payment.provider == provider, Payment.provider_payment_id == event.provider_payment_id)
        .with_for_update()
    )
    if payment is None:
        raise err(404, "payment_not_found")
    if event.status == "paid":
        if payment.status == "paid":
            return payment  # repeated webhook
        if event.amount_kzt != payment.amount_kzt:
            raise err(400, "amount_mismatch")
        user = await db.scalar(select(User).where(User.id == payment.user_id).with_for_update())
        payment.status = "paid"
        payment.paid_at = utcnow()
        payment.raw = event.raw
        extend_access(user)
        audit(
            db,
            None,
            "payment.paid",
            f"payment:{payment.id}",
            {"user_id": str(user.id), "access_until": user.access_until.isoformat()},
        )
    elif event.status == "failed":
        if payment.status == "pending":
            payment.status = "failed"
            payment.raw = event.raw
    elif event.status == "refunded" and payment.status == "paid":
        payment.status = "refunded"
        payment.raw = event.raw
        audit(db, None, "payment.refunded", f"payment:{payment.id}", {})
    await db.commit()
    return payment
