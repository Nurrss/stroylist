import hashlib
import hmac
import json
from dataclasses import dataclass
from typing import Literal, Protocol

from fastapi import Request

from app.core.config import settings
from app.core.errors import err
from app.payments.models import Payment
from app.users.models import User


@dataclass
class CreateResult:
    redirect_url: str | None = None
    widget_params: dict | None = None


@dataclass
class PaymentEvent:
    provider_payment_id: str
    status: Literal["paid", "failed", "refunded"]
    amount_kzt: int
    raw: dict


class PaymentProvider(Protocol):
    name: str

    async def create_payment(self, user: User, plan: str, payment: Payment, locale: str) -> CreateResult: ...

    async def verify_webhook(self, request: Request) -> PaymentEvent: ...


class MockPaymentProvider:
    """Test provider: a page on our site with 'Pay / Decline' buttons that triggers a signed webhook.
    Card data is never entered on our site — real providers will redirect or show their widget."""

    name = "mock"

    def __init__(self, secret: str):
        self.secret = secret.encode()

    def sign(self, body: bytes) -> str:
        return hmac.new(self.secret, body, hashlib.sha256).hexdigest()

    async def create_payment(self, user: User, plan: str, payment: Payment, locale: str) -> CreateResult:
        url = f"{settings.public_base_url}/{locale}/subscribe/mock?pid={payment.provider_payment_id}"
        return CreateResult(redirect_url=url)

    def verify_raw(self, body: bytes, signature: str | None) -> PaymentEvent:
        if not signature or not hmac.compare_digest(self.sign(body), signature):
            raise err(400, "bad_signature")
        try:
            data = json.loads(body)
            status = data["status"]
            if status not in ("paid", "failed", "refunded"):
                raise ValueError
            return PaymentEvent(
                provider_payment_id=str(data["payment_id"]), status=status, amount_kzt=int(data["amount"]), raw=data
            )
        except (ValueError, KeyError, TypeError):
            raise err(400, "bad_payload")

    async def verify_webhook(self, request: Request) -> PaymentEvent:
        body = await request.body()
        return self.verify_raw(body, request.headers.get("x-signature"))


_providers: dict[str, PaymentProvider] = {"mock": MockPaymentProvider(settings.mock_webhook_secret)}


def get_provider(name: str | None = None) -> PaymentProvider:
    p = _providers.get(name or settings.payment_provider)
    if p is None:
        raise err(404, "provider_not_found")
    return p
