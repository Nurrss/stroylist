import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

Locale = Literal["kk", "ru", "en"]


class MeOut(BaseModel):
    id: uuid.UUID
    role: str
    name: str
    phone: str
    email: str | None
    city: str
    locale: str
    trial_ends_at: datetime | None
    access_until: datetime | None
    access_ends_at: datetime | None
    access_active: bool
    is_trial: bool
    days_left: int
    price_kzt: int
    new_requests: int = 0
    cart_count: int = 0


class ProfileIn(BaseModel):
    """Only these fields can be changed by the user. role/access_until etc. are ignored."""

    model_config = ConfigDict(extra="ignore")

    name: str | None = Field(default=None, min_length=2, max_length=120)
    city: str | None = Field(default=None, max_length=80)
    email: EmailStr | None = None
    locale: Locale | None = None

    @field_validator("name", "city")
    @classmethod
    def strip(cls, v: str | None) -> str | None:
        return v.strip() if isinstance(v, str) else v
