import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Status = Literal["new", "in_progress", "done", "rejected"]


class Edges(BaseModel):
    """Кромка: L1/L2 — long sides, W1/W2 — short sides."""

    edge_l1: bool = False
    edge_l2: bool = False
    edge_w1: bool = False
    edge_w2: bool = False


class CartQtyIn(BaseModel):
    qty: int = Field(ge=1, le=100_000)
    # omitted = keep what is already set on the draft line
    edge_l1: bool | None = None
    edge_l2: bool | None = None
    edge_w1: bool | None = None
    edge_w2: bool | None = None


class CartLine(Edges):
    product_id: uuid.UUID
    material: str
    width_mm: Decimal
    length_mm: Decimal
    stock: int
    qty: int
    available: bool


class CartGroup(BaseModel):
    seller_id: uuid.UUID
    seller_name: str
    lines: list[CartLine]
    total_qty: int


class CartOut(BaseModel):
    groups: list[CartGroup]
    count: int
    sellers: int
    total_qty: int


class SubmitIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    comment: str = Field(default="", max_length=2000)


class ItemOut(Edges):
    model_config = ConfigDict(from_attributes=True)

    product_id: uuid.UUID | None
    material: str
    width_mm: Decimal
    length_mm: Decimal
    qty_requested: int
    stock: int | None = None  # seller view: current qty on hand


class Party(BaseModel):
    id: uuid.UUID
    name: str
    city: str
    phone: str | None = None  # only shown to the seller (buyer's contacts)
    whatsapp: str | None = None


class RequestBrief(BaseModel):
    id: uuid.UUID
    number: int
    status: Status
    created_at: datetime
    updated_at: datetime
    counterpart: Party
    items_count: int
    total_qty: int
    comment: str


class RequestDetail(RequestBrief):
    items: list[ItemOut]


class RequestList(BaseModel):
    items: list[RequestBrief]
    counts: dict[str, int]


class SubmitOut(BaseModel):
    requests: list[RequestBrief]


class StatusIn(BaseModel):
    status: Status


# ---- Мебельщик's own cutting list (заказ на распил) -------------------------------------------


class OrderLine(Edges):
    """One part: length × width (mm), quantity, кромка on L1/L2 (long sides) and W1/W2 (short sides)."""

    model_config = ConfigDict(extra="ignore")
    length_mm: Decimal = Field(gt=0, le=10_000, decimal_places=1)
    width_mm: Decimal = Field(gt=0, le=10_000, decimal_places=1)
    qty: int = Field(ge=1, le=100_000)


class OrderDraftIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    lines: list[OrderLine] = Field(default_factory=list, max_length=500)
    comment: str = Field(default="", max_length=2000)


class OrderDraftOut(BaseModel):
    lines: list[OrderLine]
    comment: str
    updated_at: datetime | None


class Center(BaseModel):
    """An ЛДСП центр (seller) the order can be sent to. No contacts here."""

    id: uuid.UUID
    name: str
    city: str


class OrderSubmitIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    seller_id: uuid.UUID
