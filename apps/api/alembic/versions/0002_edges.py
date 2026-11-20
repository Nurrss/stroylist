"""edge banding (кромка) L1/L2/W1/W2 on draft lines and request items

Revision ID: 0002
Revises: 0001
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = ("cart_items", "request_items")
EDGES = ("edge_l1", "edge_l2", "edge_w1", "edge_w2")


def upgrade() -> None:
    for table in TABLES:
        for col in EDGES:
            op.add_column(table, sa.Column(col, sa.Boolean(), server_default=sa.text("false"), nullable=False))


def downgrade() -> None:
    for table in TABLES:
        for col in EDGES:
            op.drop_column(table, col)
