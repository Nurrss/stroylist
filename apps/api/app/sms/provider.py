import logging
from typing import Protocol

from app.core.config import settings

log = logging.getLogger("sms")


class SmsProvider(Protocol):
    async def send(self, phone: str, text: str) -> None: ...


class ConsoleSmsProvider:
    """Dev provider: prints the message to the server log. A real provider is plugged in later."""

    sent: list[tuple[str, str]] = []  # kept for tests

    async def send(self, phone: str, text: str) -> None:
        self.sent.append((phone, text))
        if settings.env != "prod":
            log.warning("SMS to %s: %s", phone, text)
        else:
            log.warning("SMS to %s queued (console provider)", phone)


_provider: SmsProvider = ConsoleSmsProvider()


def get_sms_provider() -> SmsProvider:
    return _provider
