import math

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.db import utcnow
from app.core.deps import has_active_access
from app.core.security import access_end
from app.requests.models import CartItem, Request
from app.users.models import User
from app.users.schemas import MeOut


def plan_price(role: str) -> int:
    return settings.price_seller if role == "seller" else settings.price_buyer if role == "buyer" else 0


def user_status(user: User) -> str:
    """trial | active | expired | blocked (admin list + badges)."""
    if user.is_blocked:
        return "blocked"
    now = utcnow()
    if user.access_until and user.access_until > now:
        return "active"
    if user.trial_ends_at and user.trial_ends_at > now:
        return "trial"
    if user.phone_verified_at is None:
        return "unverified"
    return "expired"


async def build_me(db: AsyncSession, user: User) -> MeOut:
    end = access_end(user.trial_ends_at, user.access_until)
    now = utcnow()
    days_left = max(0, math.ceil((end - now).total_seconds() / 86400)) if end else 0
    is_trial = bool(
        user.trial_ends_at and user.trial_ends_at > now and not (user.access_until and user.access_until > now)
    )
    new_requests = cart_count = 0
    if user.role == "seller":
        new_requests = (
            await db.scalar(
                select(func.count()).select_from(Request).where(Request.seller_id == user.id, Request.status == "new")
            )
            or 0
        )
    elif user.role == "buyer":
        cart_count = (
            await db.scalar(select(func.count()).select_from(CartItem).where(CartItem.buyer_id == user.id)) or 0
        )
    return MeOut(
        id=user.id,
        role=user.role,
        name=user.name,
        phone=user.phone,
        email=user.email,
        city=user.city,
        locale=user.locale,
        trial_ends_at=user.trial_ends_at,
        access_until=user.access_until,
        access_ends_at=end,
        access_active=has_active_access(user),
        is_trial=is_trial,
        days_left=days_left,
        price_kzt=plan_price(user.role),
        new_requests=new_requests,
        cart_count=cart_count,
    )
