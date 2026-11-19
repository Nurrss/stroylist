import secrets
from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.db import utcnow
from app.core.errors import err
from app.core.security import hmac_code, new_sms_code
from app.sms.models import SmsCode
from app.sms.provider import get_sms_provider

TEXTS = {
    "ru": "{site}: код подтверждения {code}. Никому его не сообщайте.",
    "kk": "{site}: растау коды {code}. Оны ешкімге айтпаңыз.",
    "en": "{site}: your code is {code}. Do not share it.",
}


async def send_code(db: AsyncSession, phone: str, purpose: str, locale: str = "ru") -> None:
    now = utcnow()
    last = await db.scalar(
        select(SmsCode)
        .where(SmsCode.phone == phone, SmsCode.purpose == purpose)
        .order_by(SmsCode.created_at.desc())
        .limit(1)
    )
    if last and last.created_at > now - timedelta(seconds=settings.sms_resend_seconds):
        wait = settings.sms_resend_seconds - int((now - last.created_at).total_seconds())
        raise err(429, "sms_too_soon", retry_after=max(wait, 1))
    # invalidate older codes
    await db.execute(
        update(SmsCode)
        .where(SmsCode.phone == phone, SmsCode.purpose == purpose, SmsCode.used_at.is_(None))
        .values(used_at=now)
    )
    code = settings.demo_sms_code or new_sms_code()
    db.add(
        SmsCode(
            phone=phone,
            purpose=purpose,
            code_hash=hmac_code(phone, code),
            expires_at=now + timedelta(minutes=settings.sms_code_ttl_minutes),
            created_at=now,
        )
    )
    await db.commit()
    text = TEXTS.get(locale, TEXTS["ru"]).format(site=settings.site_name, code=code)
    await get_sms_provider().send(phone, text)


async def check_code(db: AsyncSession, phone: str, purpose: str, code: str) -> None:
    """Marks the code used on success; raises on failure. Commits attempt counters."""
    now = utcnow()
    row = await db.scalar(
        select(SmsCode)
        .where(SmsCode.phone == phone, SmsCode.purpose == purpose, SmsCode.used_at.is_(None))
        .order_by(SmsCode.created_at.desc())
        .limit(1)
        .with_for_update()
    )
    if row is None or row.expires_at < now:
        raise err(400, "code_expired")
    if row.attempts >= settings.sms_max_attempts:
        raise err(429, "code_attempts")
    if not secrets.compare_digest(row.code_hash, hmac_code(phone, code.strip())):
        row.attempts += 1
        await db.commit()
        raise err(400, "code_invalid", attempts_left=max(settings.sms_max_attempts - row.attempts, 0))
    row.used_at = now
