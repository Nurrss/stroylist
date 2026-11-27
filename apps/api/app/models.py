"""Import every model so Alembic and the app see full metadata."""

from app.admin.models import AuditLog
from app.catalog.models import Complaint
from app.payments.models import Payment
from app.products.models import Product
from app.requests.models import CartItem, OrderDraft, Request, RequestItem
from app.sms.models import SmsCode
from app.users.models import LoginAttempt, PhoneReveal, RefreshToken, User

__all__ = [
    "AuditLog",
    "CartItem",
    "Complaint",
    "LoginAttempt",
    "OrderDraft",
    "Payment",
    "PhoneReveal",
    "Product",
    "RefreshToken",
    "Request",
    "RequestItem",
    "SmsCode",
    "User",
]
