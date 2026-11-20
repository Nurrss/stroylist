import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    ForeignKey,
    Integer,
    Numeric,
    Sequence,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

request_number_seq = Sequence("request_number_seq", start=1001)

# Edge banding (кромка) per side: L1/L2 — the two long sides, W1/W2 — the two short sides
EDGE_FIELDS = ("edge_l1", "edge_l2", "edge_w1", "edge_w2")


class EdgesMixin:
    edge_l1: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    edge_l2: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    edge_w1: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    edge_w2: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")


class CartItem(EdgesMixin, Base):
    __tablename__ = "cart_items"
    __table_args__ = (UniqueConstraint("buyer_id", "product_id", name="uq_cart_buyer_product"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    buyer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"))
    qty: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class Request(Base):
    __tablename__ = "requests"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    number: Mapped[int] = mapped_column(
        BigInteger, request_number_seq, server_default=request_number_seq.next_value(), unique=True
    )
    buyer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    seller_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[str] = mapped_column(String(12), default="new")  # new|in_progress|done|rejected
    comment: Mapped[str] = mapped_column(Text, default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now())


class RequestItem(EdgesMixin, Base):
    __tablename__ = "request_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    request_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("requests.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"))
    material: Mapped[str] = mapped_column(String(120))
    width_mm: Mapped[Decimal] = mapped_column(Numeric(8, 1))
    length_mm: Mapped[Decimal] = mapped_column(Numeric(8, 1))
    # legacy snapshot fields, no longer filled
    thickness_mm: Mapped[Decimal | None] = mapped_column(Numeric(8, 1), nullable=True)
    price_kzt: Mapped[int | None] = mapped_column(Integer, nullable=True)
    city: Mapped[str | None] = mapped_column(String(80), nullable=True)
    qty_requested: Mapped[int] = mapped_column(Integer)
