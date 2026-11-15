from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: Literal["dev", "test", "prod"] = "dev"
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

    price_seller: int = 9999
    price_buyer: int = 4999
    trial_days: int = 3
    period_days: int = 30

    sms_provider: Literal["console"] = "console"
    sms_code_ttl_minutes: int = 5
    sms_max_attempts: int = 5
    sms_resend_seconds: int = 60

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
        if self.env == "prod":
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
