from datetime import timedelta

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.schemas import (
    LoginIn,
    OkOut,
    PhoneIn,
    RegisterIn,
    RegisterOut,
    ResendIn,
    ResetConfirmIn,
    ResetTokenOut,
    VerifyIn,
)
from app.auth.service import (
    check_locked,
    clear_session,
    issue_session,
    register_failure,
    reset_failures,
    revoke_all,
    rotate_refresh,
)
from app.core.config import settings
from app.core.db import get_db, utcnow
from app.core.deps import REFRESH_COOKIE, current_user_optional
from app.core.errors import err
from app.core.ratelimit import client_ip, limiter
from app.core.security import (
    create_jwt,
    decode_jwt,
    hash_password,
    normalize_phone,
    sha256,
    verify_password,
)
from app.sms.service import check_code, send_code
from app.users.models import RefreshToken, User
from app.users.schemas import MeOut
from app.users.service import build_me

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/csrf", response_model=OkOut)
async def csrf():
    """Any response sets the csrf cookie if missing; this endpoint just makes it explicit."""
    return OkOut()


@router.post("/register", response_model=RegisterOut)
@limiter.limit("10/hour")
async def register(request: Request, body: RegisterIn, db: AsyncSession = Depends(get_db)):
    if not body.consent:
        raise err(422, "consent_required")
    existing = await db.scalar(select(User).where(User.phone == body.phone))
    if existing and existing.phone_verified_at is not None:
        raise err(409, "phone_taken")
    if body.email:
        email_owner = await db.scalar(select(User.id).where(User.email == body.email.lower()))
        if email_owner and (not existing or email_owner != existing.id):
            raise err(409, "email_taken")
    user = existing or User(phone=body.phone)
    user.role = body.role
    user.name = body.name
    user.city = body.city
    user.email = body.email.lower() if body.email else None
    user.password_hash = hash_password(body.password)
    user.locale = body.locale
    user.consent_at = utcnow()
    if existing is None:
        db.add(user)
    await db.commit()
    await send_code(db, body.phone, "register", body.locale)
    return RegisterOut(phone=body.phone, resend_after=settings.sms_resend_seconds)


@router.post("/sms/resend", response_model=RegisterOut)
@limiter.limit("10/hour")
async def resend(request: Request, body: ResendIn, db: AsyncSession = Depends(get_db)):
    user = await db.scalar(select(User).where(User.phone == body.phone))
    should_send = user is not None and (
        (body.purpose == "register" and user.phone_verified_at is None)
        or (body.purpose == "reset" and user.phone_verified_at is not None and not user.is_blocked)
    )
    if should_send:
        await send_code(db, body.phone, body.purpose, user.locale)
    return RegisterOut(phone=body.phone, resend_after=settings.sms_resend_seconds)


@router.post("/register/verify", response_model=MeOut)
@limiter.limit("20/hour")
async def register_verify(request: Request, response: Response, body: VerifyIn, db: AsyncSession = Depends(get_db)):
    user = await db.scalar(select(User).where(User.phone == body.phone).with_for_update())
    if user is None or user.phone_verified_at is not None:
        raise err(400, "code_expired")
    await check_code(db, body.phone, "register", body.code)
    now = utcnow()
    user.phone_verified_at = now
    user.trial_ends_at = now + timedelta(days=settings.trial_days)  # trial starts at verification
    await issue_session(db, user, request, response)
    return await build_me(db, user)


@router.post("/login", response_model=MeOut)
@limiter.limit("30/minute")
async def login(request: Request, response: Response, body: LoginIn, db: AsyncSession = Depends(get_db)):
    login_value = body.login.strip().lower()
    phone = normalize_phone(login_value) if "@" not in login_value else None
    acc_key = "acc:" + (phone or login_value)
    keys = ["ip:" + client_ip(request), acc_key]
    await check_locked(db, keys)
    cond = User.phone == phone if phone else User.email == login_value
    user = await db.scalar(select(User).where(cond))
    ok = verify_password(body.password, user.password_hash if user else None)
    if not ok or user is None:
        await register_failure(db, keys)
        raise err(401, "invalid_credentials")
    if user.is_blocked:
        raise err(403, "account_blocked")
    if user.phone_verified_at is None:
        raise err(403, "phone_not_verified", phone=user.phone)
    await reset_failures(db, acc_key)
    await issue_session(db, user, request, response)
    return await build_me(db, user)


@router.post("/refresh", response_model=OkOut)
@limiter.limit("60/minute")
async def refresh(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    await rotate_refresh(db, request.cookies.get(REFRESH_COOKIE), request, response)
    return OkOut()


@router.post("/logout", response_model=OkOut)
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    user: User | None = Depends(current_user_optional),
):
    raw = request.cookies.get(REFRESH_COOKIE)
    if raw:
        row = await db.scalar(select(RefreshToken).where(RefreshToken.token_hash == sha256(raw)))
        if row and row.revoked_at is None:
            row.revoked_at = utcnow()
            await db.commit()
    clear_session(response)
    return OkOut()


@router.post("/reset/start", response_model=RegisterOut)
@limiter.limit("5/hour")
async def reset_start(request: Request, body: PhoneIn, db: AsyncSession = Depends(get_db)):
    user = await db.scalar(select(User).where(User.phone == body.phone))
    # same answer whether the phone exists or not (no account enumeration)
    if user and user.phone_verified_at is not None and not user.is_blocked:
        try:
            await send_code(db, body.phone, "reset", user.locale)
        except Exception as e:  # noqa: BLE001 - too-soon must not reveal existence either
            if getattr(e, "status_code", None) != 429:
                raise
    return RegisterOut(phone=body.phone, resend_after=settings.sms_resend_seconds)


@router.post("/reset/verify", response_model=ResetTokenOut)
@limiter.limit("20/hour")
async def reset_verify(request: Request, body: VerifyIn, db: AsyncSession = Depends(get_db)):
    user = await db.scalar(select(User).where(User.phone == body.phone))
    if user is None or user.phone_verified_at is None:
        raise err(400, "code_expired")
    await check_code(db, body.phone, "reset", body.code)
    await db.commit()
    token = create_jwt(user.id, "reset", timedelta(minutes=15), {"pwh": sha256(user.password_hash)[:16]})
    return ResetTokenOut(reset_token=token)


@router.post("/reset/confirm", response_model=OkOut)
@limiter.limit("20/hour")
async def reset_confirm(request: Request, response: Response, body: ResetConfirmIn, db: AsyncSession = Depends(get_db)):
    data = decode_jwt(body.reset_token, "reset")
    user = await db.get(User, data["sub"]) if data else None
    if user is None or data.get("pwh") != sha256(user.password_hash)[:16]:
        raise err(400, "reset_token_invalid")
    user.password_hash = hash_password(body.password)
    await revoke_all(db, user.id)
    await reset_failures(db, "acc:" + user.phone)
    await db.commit()
    clear_session(response)
    return OkOut()
