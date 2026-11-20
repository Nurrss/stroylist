import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Integer, Numeric, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.edges import EdgesMixin


class Product(EdgesMixin, Base):
    __tablename__ = "products"
    __table_args__ = (
        CheckConstraint("qty >= 0", name="qty_nonneg"),
        CheckConstraint("price_kzt >= 0", name="price_nonneg"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    seller_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    material: Mapped[str] = mapped_column(String(120), index=True)
    width_mm: Mapped[Decimal] = mapped_column(Numeric(8, 1))
    length_mm: Mapped[Decimal] = mapped_column(Numeric(8, 1))
    qty: Mapped[int] = mapped_column(Integer)
    # legacy, no longer entered or shown (removed from the product table by the customer)
    thickness_mm: Mapped[Decimal | None] = mapped_column(Numeric(8, 1), nullable=True)
    price_kzt: Mapped[int | None] = mapped_column(Integer, nullable=True)
    city: Mapped[str | None] = mapped_column(String(80), index=True, nullable=True)
    note: Mapped[str] = mapped_column(String(500), default="", server_default="")
    is_hidden: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now())
