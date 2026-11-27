import re
from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # demo = public preview (e.g. Render): prod-like cookies/secrets, but seed and a fixed SMS code allowed
    env: Literal["dev", "test", "demo", "prod"] = "dev"
    site_name: str = "Stroylist"
    database_url: str = "postgresql+asyncpg://postgres@localhost:5433/stroylist"

    jwt_secret: str = Field(default="dev-only-change-me-0123456789abcdef0123456789")
    access_ttl_minutes: int = 15
    refresh_ttl_days: int = 30
    cookie_secure: bool = True
    cookie_domain: str | None = None
    # Origins allowed to send state-changing requests (CSRF Origin check)
    allowed_origins: list[str] = ["http://localhost:3000"]
    public_base_url: str = "http://localhost:3000"

    price_seller: int = 99990
    price_buyer: int = 19990
    trial_days: int = 3
    period_days: int = 30

    sms_provider: Literal["console"] = "console"
    sms_code_ttl_minutes: int = 5
    sms_max_attempts: int = 5
    sms_resend_seconds: int = 60
    # demo only: every SMS code equals this value and is shown on the code screen
    demo_sms_code: str | None = None

    payment_provider: Literal["mock"] = "mock"
    mock_webhook_secret: str = "dev-mock-webhook-secret"

    login_max_failures: int = 5
    login_lock_minutes: int = 15
    phone_reveal_daily_limit: int = 50

    import_max_bytes: int = 5 * 1024 * 1024
    import_max_rows: int = 2000

    rate_limit_enabled: bool = True
    trust_proxy_headers: bool = False

    @model_validator(mode="after")
    def prod_secrets(self) -> "Settings":
        # Render/Heroku give postgres:// URLs; SQLAlchemy async needs the asyncpg driver
        for prefix in ("postgres://", "postgresql://"):
            if self.database_url.startswith(prefix):
                self.database_url = "postgresql+asyncpg://" + self.database_url[len(prefix) :]
        if self.demo_sms_code is not None and (self.env == "prod" or not re.fullmatch(r"\d{6}", self.demo_sms_code)):
            raise ValueError("DEMO_SMS_CODE: 6 digits, not allowed in prod")
        if self.env in ("prod", "demo"):
            weak = [
                n
                for n in ("jwt_secret", "mock_webhook_secret")
                if "dev" in getattr(self, n) or len(getattr(self, n)) < 32
            ]
            if weak:
                raise ValueError(f"set strong values for {', '.join(weak).upper()} in .env (prod)")
            if not self.cookie_secure:
                raise ValueError("COOKIE_SECURE must be true in prod")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
