"""Outbox consumer cursors (background workers, webhook senders).

Purely additive.

Revision ID: 0005
Revises: 0004
"""
from alembic import op
import sqlalchemy as sa

import app.database

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "consumer_cursors",
        sa.Column("name", sa.String(length=64), nullable=False),
        sa.Column("last_event_id", sa.Integer(), nullable=False),
        sa.Column("updated_at", app.database.UTCDateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("name", name=op.f("pk_consumer_cursors")),
    )


def downgrade() -> None:
    op.drop_table("consumer_cursors")
