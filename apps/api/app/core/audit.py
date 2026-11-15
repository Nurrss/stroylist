import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.admin.models import AuditLog


def audit(db: AsyncSession, actor_id: uuid.UUID | None, action: str, target: str, data: dict | None = None):
    db.add(AuditLog(actor_id=actor_id, action=action, target=target, data=data or {}))
