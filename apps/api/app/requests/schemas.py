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
    thickness_mm: Decimal
    price_kzt: int
    city: str
    stock: int
    qty: int
    sum_kzt: int
    available: bool


class CartGroup(BaseModel):
    seller_id: uuid.UUID
    seller_name: str
    seller_city: str
    lines: list[CartLine]
    total_kzt: int


class CartOut(BaseModel):
    groups: list[CartGroup]
    count: int
    sellers: int
    total_kzt: int


class SubmitIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    comment: str = Field(default="", max_length=2000)


class ItemOut(Edges):
    model_config = ConfigDict(from_attributes=True)

    product_id: uuid.UUID | None
    material: str
    width_mm: Decimal
    length_mm: Decimal
    thickness_mm: Decimal
    price_kzt: int
    city: str
    qty_requested: int
    stock: int | None = None  # seller view: current qty on hand
    sum_kzt: int


class Party(BaseModel):
    id: uuid.UUID
    name: str
    city: str
    phone: str
    whatsapp: str


class RequestBrief(BaseModel):
    id: uuid.UUID
    number: int
    status: Status
    created_at: datetime
    updated_at: datetime
    counterpart: Party
    items_count: int
    total_kzt: int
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
