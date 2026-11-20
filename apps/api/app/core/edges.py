"""Edge banding (кромка) per side: L1/L2 — the two long sides, W1/W2 — the two short sides."""

from sqlalchemy import Boolean
from sqlalchemy.orm import Mapped, mapped_column

EDGE_FIELDS = ("edge_l1", "edge_l2", "edge_w1", "edge_w2")
EDGE_HEADERS = ["L1", "L2", "W1", "W2"]

TRUTHY = {"1", "true", "да", "иә", "yes", "y", "+", "x", "х", "✓", "v"}


def parse_edge(value) -> bool:
    """Excel / paste friendly: «Да», «+», «1», «x», TRUE… → True; empty, «нет», 0 → False."""
    if isinstance(value, bool):
        return value
    if isinstance(value, int | float):
        return value != 0
    return str(value or "").strip().lower() in TRUTHY


class EdgesMixin:
    edge_l1: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    edge_l2: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    edge_w1: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    edge_w2: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
