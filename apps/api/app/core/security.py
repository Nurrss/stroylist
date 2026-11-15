import hashlib
import hmac
import re
import secrets
import uuid
from datetime import datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.core.config import settings
from app.core.db import utcnow

_ph = PasswordHasher()
# A valid hash used to equalize timing when the user does not exist.
_DUMMY_HASH = _ph.hash("dummy-password-for-timing")


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        return _ph.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


def sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def hmac_code(phone: str, code: str) -> str:
    """SMS codes are short, so a keyed hash is used instead of a plain one."""
    return hmac.new(settings.jwt_secret.encode(), f"{phone}:{code}".encode(), hashlib.sha256).hexdigest()


def new_sms_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def new_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def create_jwt(sub: uuid.UUID, kind: str, ttl: timedelta, extra: dict | None = None) -> str:
    now = utcnow()
    payload = {"sub": str(sub), "typ": kind, "iat": int(now.timestamp()), "exp": int((now + ttl).timestamp())}
    if extra:
        payload.update(extra)
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def decode_jwt(token: str, kind: str) -> dict | None:
    try:
        data = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    if data.get("typ") != kind:
        return None
    return data


PHONE_RE = re.compile(r"^\+7\d{10}$")


def normalize_phone(raw: str) -> str | None:
    """Kazakhstan numbers to E.164: '8 (701) 555-12-34' -> '+77015551234'."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 11 and digits[0] in "78":
        digits = "7" + digits[1:]
    elif len(digits) == 10:
        digits = "7" + digits
    phone = "+" + digits
    return phone if PHONE_RE.match(phone) else None


def mask_phone(phone: str) -> str:
    return phone[:-4] + "**" + phone[-2:] if len(phone) > 6 else phone


def access_end(trial_ends_at: datetime | None, access_until: datetime | None) -> datetime | None:
    vals = [v for v in (trial_ends_at, access_until) if v is not None]
    return max(vals) if vals else None
