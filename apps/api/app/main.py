import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from sqlalchemy import text

from app.admin.router import router as admin_router
from app.auth.router import router as auth_router
from app.catalog.router import router as catalog_router
from app.core.config import settings
from app.core.csrf import CSRFMiddleware, SecurityHeadersMiddleware
from app.core.db import engine
from app.core.ratelimit import limiter
from app.payments.router import router as payments_router
from app.products.router import router as products_router
from app.requests.router import buyer_router, seller_router
from app.users.router import router as users_router

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

app = FastAPI(
    title=f"{settings.site_name} API",
    docs_url=None if settings.env == "prod" else "/api/docs",
    openapi_url=None if settings.env == "prod" else "/api/openapi.json",
    redoc_url=None,
)
app.state.limiter = limiter
app.add_middleware(CSRFMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
# No CORSMiddleware on purpose: the web app proxies /api/* so everything is same-origin.


@app.exception_handler(RateLimitExceeded)
async def rate_limited(request: Request, exc: RateLimitExceeded):
    return JSONResponse({"detail": {"code": "rate_limited"}}, status_code=429)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    fields = {}
    for e in exc.errors():
        loc = [str(x) for x in e.get("loc", []) if x not in ("body", "query", "path")]
        msg = e.get("msg", "")
        code = msg.removeprefix("Value error, ") if msg.startswith("Value error, ") else e.get("type", "invalid")
        fields[".".join(loc) or "_"] = code
    return JSONResponse({"detail": {"code": "validation", "fields": fields}}, status_code=422)


@app.get("/api/health")
async def health():
    async with engine.connect() as conn:
        await conn.execute(text("select 1"))
    return {"status": "ok"}


@app.get("/api/config")
async def config():
    return {
        "site_name": settings.site_name,
        "price_seller": settings.price_seller,
        "price_buyer": settings.price_buyer,
        "trial_days": settings.trial_days,
        "period_days": settings.period_days,
        "phone_reveal_daily_limit": settings.phone_reveal_daily_limit,
        "import_max_rows": settings.import_max_rows,
        "import_max_mb": settings.import_max_bytes // (1024 * 1024),
        "demo_sms_code": settings.demo_sms_code,
        "cities": [
            "Алматы",
            "Астана",
            "Шымкент",
            "Караганда",
            "Актобе",
            "Атырау",
            "Павлодар",
            "Усть-Каменогорск",
            "Тараз",
            "Костанай",
            "Кызылорда",
            "Уральск",
            "Петропавловск",
            "Актау",
            "Туркестан",
            "Семей",
        ],
        "payment_provider": settings.payment_provider,
    }


for r in (
    auth_router,
    users_router,
    products_router,
    catalog_router,
    buyer_router,
    seller_router,
    payments_router,
    admin_router,
):
    app.include_router(r)
