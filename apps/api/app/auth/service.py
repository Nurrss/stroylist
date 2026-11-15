import uuid
from datetime import timedelta

from fastapi import Request, Response
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.db import utcnow
from app.core.deps import ACCESS_COOKIE, REFRESH_COOKIE
from app.core.errors import err
from app.core.security import create_jwt, new_refresh_token, sha256
from app.users.models import LoginAttempt, RefreshToken, User

REFRESH_PATH = "/api/auth"


def _cookie(response: Response, name: str, value: str, max_age: int, path: str = "/") -> None:
    response.set_cookie(
        name,
        value,
        max_age=max_age,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path=path,
        domain=settings.cookie_domain,
    )


async def issue_session(db: AsyncSession, user: User, request: Request, response: Response) -> None:
    access = create_jwt(user.id, "access", timedelta(minutes=settings.access_ttl_minutes), {"role": user.role})
    raw = new_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=sha256(raw),
            expires_at=utcnow() + timedelta(days=settings.refresh_ttl_days),
            user_agent=(request.headers.get("user-agent") or "")[:300],
        )
    )
    await db.commit()
    _cookie(response, ACCESS_COOKIE, access, settings.access_ttl_minutes * 60)
    _cookie(response, REFRESH_COOKIE, raw, settings.refresh_ttl_days * 86400, REFRESH_PATH)
    response.set_cookie(
        "locale",
        user.locale,
        max_age=365 * 86400,
        samesite="lax",
        path="/",
        secure=settings.cookie_secure,
        domain=settings.cookie_domain,
    )


def clear_session(response: Response) -> None:
    response.delete_cookie(ACCESS_COOKIE, path="/", domain=settings.cookie_domain)
    response.delete_cookie(REFRESH_COOKIE, path=REFRESH_PATH, domain=settings.cookie_domain)


async def revoke_all(db: AsyncSession, user_id: uuid.UUID) -> None:
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )


async def rotate_refresh(db: AsyncSession, raw: str | None, request: Request, response: Response) -> User:
    if not raw:
        raise err(401, "not_authenticated")
    row = await db.scalar(select(RefreshToken).where(RefreshToken.token_hash == sha256(raw)).with_for_update())
    now = utcnow()
    if row is None:
        raise err(401, "not_authenticated")
    if row.revoked_at is not None:
        # token reuse: someone replayed an old token → kill every session of this user
        await revoke_all(db, row.user_id)
        await db.commit()
        raise err(401, "not_authenticated")
    if row.expires_at < now:
        raise err(401, "not_authenticated")
    user = await db.get(User, row.user_id)
    if user is None or user.is_blocked:
        raise err(401, "not_authenticated")
    row.revoked_at = now
    await issue_session(db, user, request, response)
    return user


# ---- login lockout -------------------------------------------------------------------------


async def check_locked(db: AsyncSession, keys: list[str]) -> None:
    now = utcnow()
    rows = (await db.scalars(select(LoginAttempt).where(LoginAttempt.key.in_(keys)))).all()
    for r in rows:
        if r.locked_until and r.locked_until > now:
            raise err(429, "login_locked", retry_after=int((r.locked_until - now).total_seconds()) + 1)


async def register_failure(db: AsyncSession, keys: list[str]) -> None:
    now = utcnow()
    for key in keys:
        row = await db.get(LoginAttempt, key, with_for_update=True)
        if row is None:
            row = LoginAttempt(key=key, failures=0)
            db.add(row)
        if row.locked_until and row.locked_until <= now:
            row.failures, row.locked_until = 0, None
        row.failures += 1
        row.updated_at = now
        if row.failures >= settings.login_max_failures:
            row.locked_until = now + timedelta(minutes=settings.login_lock_minutes)
            row.failures = 0
    await db.commit()


async def reset_failures(db: AsyncSession, key: str) -> None:
    row = await db.get(LoginAttempt, key)
    if row:
        await db.delete(row)
