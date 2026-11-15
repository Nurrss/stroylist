from collections.abc import Callable

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db, utcnow
from app.core.errors import err
from app.core.security import access_end, decode_jwt
from app.users.models import User

ACCESS_COOKIE = "access_token"
REFRESH_COOKIE = "refresh_token"
CSRF_COOKIE = "csrf_token"


def has_active_access(user: User) -> bool:
    if user.is_blocked or user.phone_verified_at is None:
        return False
    if user.role == "admin":
        return True
    end = access_end(user.trial_ends_at, user.access_until)
    return end is not None and utcnow() < end


async def current_user_optional(request: Request, db: AsyncSession = Depends(get_db)) -> User | None:
    token = request.cookies.get(ACCESS_COOKIE)
    if not token:
        return None
    data = decode_jwt(token, "access")
    if not data:
        return None
    user = await db.get(User, data["sub"])
    if user is None or user.is_blocked:
        return None
    return user


async def current_user(user: User | None = Depends(current_user_optional)) -> User:
    if user is None:
        raise err(401, "not_authenticated")
    return user


def require_role(*roles: str) -> Callable:
    async def dep(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise err(403, "forbidden_role")
        return user

    return dep


def require_active_access(*roles: str) -> Callable:
    """Role check + trial/subscription check. All catalog/product/request endpoints use this."""
    role_dep = require_role(*roles)

    async def dep(user: User = Depends(role_dep)) -> User:
        if not has_active_access(user):
            raise err(403, "access_expired")
        return user

    return dep


require_admin = require_role("admin")
