"""edge banding (кромка) L1/L2/W1/W2 on products

Revision ID: 0004
Revises: 0003
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

EDGES = ("edge_l1", "edge_l2", "edge_w1", "edge_w2")


def upgrade() -> None:
    for col in EDGES:
        op.add_column("products", sa.Column(col, sa.Boolean(), server_default=sa.text("false"), nullable=False))


def downgrade() -> None:
    for col in EDGES:
        op.drop_column("products", col)
