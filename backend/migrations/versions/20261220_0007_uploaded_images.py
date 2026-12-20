"""Uploaded donation photos. Purely additive.

Revision ID: 0007
Revises: 0006
"""
from alembic import op
import sqlalchemy as sa

import app.database

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "uploaded_images",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("key", sa.String(length=255), nullable=False),
        sa.Column("url", sa.String(length=1024), nullable=False),
        sa.Column("owner_user_id", sa.String(length=32), nullable=True),
        sa.Column("donation_id", sa.String(length=32), nullable=True),
        sa.Column("content_type", sa.String(length=32), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("created_at", app.database.UTCDateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["donation_id"], ["donations.id"],
                                name=op.f("fk_uploaded_images_donation_id_donations"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["owner_user_id"], ["users.id"],
                                name=op.f("fk_uploaded_images_owner_user_id_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_uploaded_images")),
        sa.UniqueConstraint("key", name=op.f("uq_uploaded_images_key")),
    )
    with op.batch_alter_table("uploaded_images") as batch:
        batch.create_index(batch.f("ix_uploaded_images_url"), ["url"], unique=False)
        batch.create_index(batch.f("ix_uploaded_images_owner_user_id"), ["owner_user_id"], unique=False)
        batch.create_index(batch.f("ix_uploaded_images_donation_id"), ["donation_id"], unique=False)
        batch.create_index(batch.f("ix_uploaded_images_created_at"), ["created_at"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("uploaded_images") as batch:
        for name in ("created_at", "donation_id", "owner_user_id", "url"):
            batch.drop_index(batch.f(f"ix_uploaded_images_{name}"))
    op.drop_table("uploaded_images")
