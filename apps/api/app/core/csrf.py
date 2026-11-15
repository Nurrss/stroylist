import secrets

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.config import settings
from app.core.deps import CSRF_COOKIE

SAFE = {"GET", "HEAD", "OPTIONS"}
EXEMPT_PREFIXES = ("/api/payments/webhook/",)


class CSRFMiddleware(BaseHTTPMiddleware):
    """Origin check + double-submit token for cookie-authenticated requests."""

    async def dispatch(self, request: Request, call_next):
        if request.method not in SAFE and not request.url.path.startswith(EXEMPT_PREFIXES):
            origin = request.headers.get("origin")
            if origin and origin not in settings.allowed_origins:
                return JSONResponse({"detail": {"code": "csrf_origin"}}, status_code=403)
            cookie = request.cookies.get(CSRF_COOKIE)
            header = request.headers.get("x-csrf-token")
            if not cookie or not header or not secrets.compare_digest(cookie, header):
                return JSONResponse({"detail": {"code": "csrf_token"}}, status_code=403)
        response = await call_next(request)
        if not request.cookies.get(CSRF_COOKIE):
            response.set_cookie(
                CSRF_COOKIE,
                secrets.token_urlsafe(32),
                httponly=False,
                secure=settings.cookie_secure,
                samesite="lax",
                path="/",
                domain=settings.cookie_domain,
                max_age=60 * 60 * 24 * 365,
            )
        return response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Cache-Control", "no-store")
        return response
