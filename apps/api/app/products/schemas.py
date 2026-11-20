import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    material: str
    width_mm: Decimal
    length_mm: Decimal
    qty: int
    edge_l1: bool
    edge_l2: bool
    edge_w1: bool
    edge_w2: bool
    note: str
    is_hidden: bool
    updated_at: datetime


class BulkUpsertItem(BaseModel):
    # Values are raw (strings or numbers) and validated by app.products.validation.
    # seller_id / is_hidden are not accepted.
    model_config = ConfigDict(extra="ignore")

    id: uuid.UUID | None = None
    tmp_id: str | None = Field(default=None, max_length=64)
    material: str | None = None
    width_mm: str | float | None = None
    length_mm: str | float | None = None
    qty: str | int | None = None
    edge_l1: str | bool | int | None = None
    edge_l2: str | bool | int | None = None
    edge_w1: str | bool | int | None = None
    edge_w2: str | bool | int | None = None
    note: str | None = None


class BulkIn(BaseModel):
    upsert: list[BulkUpsertItem] = Field(default_factory=list, max_length=2000)
    delete: list[uuid.UUID] = Field(default_factory=list, max_length=2000)


class BulkSaved(BaseModel):
    tmp_id: str | None
    id: uuid.UUID
    updated_at: datetime


class BulkError(BaseModel):
    tmp_id: str | None
    id: uuid.UUID | None
    errors: dict[str, str]


class BulkOut(BaseModel):
    saved: list[BulkSaved]
    deleted: list[uuid.UUID]
    errors: list[BulkError]


class ImportRow(BaseModel):
    row: int
    data: dict
    errors: dict[str, str]


class ImportPreviewOut(BaseModel):
    total: int
    ok: int
    bad: int
    rows: list[ImportRow]


class ImportCommitIn(BaseModel):
    mode: Literal["append", "replace"]
    rows: list[dict] = Field(max_length=2000)


class ImportCommitOut(BaseModel):
    created: int
    skipped: int
    deleted: int
