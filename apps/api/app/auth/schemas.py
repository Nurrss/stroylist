import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.security import normalize_phone


def _phone(v: str) -> str:
    phone = normalize_phone(v)
    if not phone:
        raise ValueError("phone_invalid")
    return phone


def _password(v: str) -> str:
    if len(v) < 8 or not re.search(r"\d", v):
        raise ValueError("password_weak")
    if len(v) > 128:
        raise ValueError("password_long")
    return v


class RegisterIn(BaseModel):
    # extra fields (access_until, trial_ends_at, is_blocked ...) are silently ignored
    model_config = ConfigDict(extra="ignore")

    role: Literal["seller", "buyer"]
    name: str = Field(min_length=2, max_length=120)
    city: str = Field(min_length=2, max_length=80)
    phone: str
    email: EmailStr | None = None
    password: str
    consent: bool
    locale: Literal["kk", "ru", "en"] = "ru"

    @field_validator("phone")
    @classmethod
    def v_phone(cls, v: str) -> str:
        return _phone(v)

    @field_validator("password")
    @classmethod
    def v_password(cls, v: str) -> str:
        return _password(v)

    @field_validator("name", "city")
    @classmethod
    def strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("email", mode="before")
    @classmethod
    def empty_email(cls, v):
        return None if v in ("", None) else v


class PhoneIn(BaseModel):
    phone: str

    @field_validator("phone")
    @classmethod
    def v_phone(cls, v: str) -> str:
        return _phone(v)


class ResendIn(PhoneIn):
    purpose: Literal["register", "reset"]


class VerifyIn(PhoneIn):
    code: str = Field(pattern=r"^\s*\d{6}\s*$")


class LoginIn(BaseModel):
    login: str = Field(min_length=3, max_length=254)  # phone or email
    password: str = Field(min_length=1, max_length=128)


class ResetConfirmIn(BaseModel):
    reset_token: str
    password: str

    @field_validator("password")
    @classmethod
    def v_password(cls, v: str) -> str:
        return _password(v)


class RegisterOut(BaseModel):
    phone: str
    resend_after: int


class ResetTokenOut(BaseModel):
    reset_token: str


class OkOut(BaseModel):
    ok: bool = True
