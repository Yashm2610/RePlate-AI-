"""Notifications inbox and transactional outbox.

* notifications: per-user in-app messages, written in the same transaction as
  the donation change they describe.
* outbox_events: append-only event log consumed by the WebSocket dispatcher
  (and later by background workers), each consumer keeping its own cursor.

Purely additive: no existing table or row is touched.

Revision ID: 0004
Revises: 0003
"""
from alembic import op
import sqlalchemy as sa

import app.database

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "notifications",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("user_id", sa.String(length=32), nullable=False),
        sa.Column("donation_id", sa.String(length=32), nullable=True),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("body", sa.String(length=500), nullable=False),
        sa.Column("created_at", app.database.UTCDateTime(timezone=True), nullable=False),
        sa.Column("read_at", app.database.UTCDateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_notifications_user_id_users"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["donation_id"], ["donations.id"], name=op.f("fk_notifications_donation_id_donations"), ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_notifications")),
    )
    with op.batch_alter_table("notifications") as batch:
        batch.create_index(batch.f("ix_notifications_user_id"), ["user_id"], unique=False)
        batch.create_index(batch.f("ix_notifications_donation_id"), ["donation_id"], unique=False)
        batch.create_index(batch.f("ix_notifications_created_at"), ["created_at"], unique=False)
        batch.create_index("ix_notifications_user_unread", ["user_id", "read_at"], unique=False)

    op.create_table(
        "outbox_events",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("topic", sa.String(length=64), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("created_at", app.database.UTCDateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_outbox_events")),
    )
    with op.batch_alter_table("outbox_events") as batch:
        batch.create_index(batch.f("ix_outbox_events_created_at"), ["created_at"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("outbox_events") as batch:
        batch.drop_index(batch.f("ix_outbox_events_created_at"))
    op.drop_table("outbox_events")
    with op.batch_alter_table("notifications") as batch:
        batch.drop_index("ix_notifications_user_unread")
        batch.drop_index(batch.f("ix_notifications_created_at"))
        batch.drop_index(batch.f("ix_notifications_donation_id"))
        batch.drop_index(batch.f("ix_notifications_user_id"))
    op.drop_table("notifications")
