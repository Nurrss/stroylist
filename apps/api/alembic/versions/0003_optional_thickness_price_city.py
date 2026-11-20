"""thickness, price and city are no longer entered: make them optional (data kept)

Revision ID: 0003
Revises: 0002
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLS = {"thickness_mm": sa.Numeric(8, 1), "price_kzt": sa.Integer(), "city": sa.String(80)}


def upgrade() -> None:
    for table in ("products", "request_items"):
        for col, type_ in COLS.items():
            op.alter_column(table, col, existing_type=type_, nullable=True)


def downgrade() -> None:
    # rows created after the upgrade have NULLs here; fill them before tightening
    for table in ("products", "request_items"):
        t = sa.table(table, sa.column("thickness_mm"), sa.column("price_kzt"), sa.column("city"))
        op.execute(t.update().where(t.c.thickness_mm.is_(None)).values(thickness_mm=0.1))
        op.execute(t.update().where(t.c.price_kzt.is_(None)).values(price_kzt=0))
        op.execute(t.update().where(t.c.city.is_(None)).values(city=""))
        for col, type_ in COLS.items():
            op.alter_column(table, col, existing_type=type_, nullable=False)
