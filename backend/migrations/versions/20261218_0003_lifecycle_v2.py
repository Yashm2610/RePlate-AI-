"""Lifecycle v2: rename statuses, add matched/rejected, food-safety checks.

* collected -> picked_up, completed -> delivered (existing rows are rewritten;
  the API still accepts the old names as aliases).
* New statuses: matched (offered to one NGO), rejected (failed pickup inspection).
* donations.matched_ngo_id / matched_at, rescue_records.recipients_served.
* New table food_safety_checks.

Downgrade maps the new states back to the closest old ones
(matched -> available, rejected -> cancelled) so no row is lost.

Revision ID: 0003
Revises: 0002
"""
from alembic import op
import sqlalchemy as sa

import app.database

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

OLD = ("available", "accepted", "pickup_scheduled", "collected", "completed", "cancelled", "expired")
NEW = ("available", "matched", "accepted", "pickup_scheduled", "picked_up", "delivered", "rejected", "cancelled", "expired")

# (table, column, enum/constraint name, nullable)
STATUS_COLUMNS = (
    ("donations", "status", "donation_status", False),
    ("donation_status_events", "from_status", "from_status_value", True),
    ("donation_status_events", "to_status", "to_status_value", False),
)


def _check_sql(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


def _swap_status_constraints(old_values, new_values, renames: dict[str, str]) -> None:
    for table, column, name, _ in STATUS_COLUMNS:
        ck = f"ck_{table}_{name}"
        with op.batch_alter_table(table) as batch:
            batch.drop_constraint(op.f(ck), type_="check")
        for old, new in renames.items():
            op.execute(sa.text(f"UPDATE {table} SET {column} = :new WHERE {column} = :old").bindparams(old=old, new=new))
        with op.batch_alter_table(table) as batch:
            batch.create_check_constraint(name, _check_sql(column, new_values))


def upgrade() -> None:
    _swap_status_constraints(OLD, NEW, {"collected": "picked_up", "completed": "delivered"})

    with op.batch_alter_table("donations") as batch:
        batch.add_column(sa.Column("matched_ngo_id", sa.String(length=32), nullable=True))
        batch.add_column(sa.Column("matched_at", app.database.UTCDateTime(timezone=True), nullable=True))
        batch.create_index(batch.f("ix_donations_matched_ngo_id"), ["matched_ngo_id"], unique=False)
        batch.create_foreign_key(
            batch.f("fk_donations_matched_ngo_id_ngos"), "ngos", ["matched_ngo_id"], ["id"], ondelete="SET NULL"
        )

    with op.batch_alter_table("rescue_records") as batch:
        batch.add_column(sa.Column("recipients_served", sa.Integer(), nullable=True))

    op.create_table(
        "food_safety_checks",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("donation_id", sa.String(length=32), nullable=False),
        sa.Column(
            "stage",
            sa.Enum("pickup", "delivery", name="safety_check_stage", native_enum=False, create_constraint=True, length=32),
            nullable=False,
        ),
        sa.Column("checked_by_user_id", sa.String(length=32), nullable=True),
        sa.Column("temperature_c", sa.Float(), nullable=True),
        sa.Column("packaging_intact", sa.Boolean(), nullable=False),
        sa.Column("appearance_ok", sa.Boolean(), nullable=False),
        sa.Column("passed", sa.Boolean(), nullable=False),
        sa.Column("notes", sa.String(length=500), nullable=False),
        sa.Column("created_at", app.database.UTCDateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "temperature_c IS NULL OR (temperature_c >= -40 AND temperature_c <= 100)",
            name=op.f("ck_food_safety_checks_temperature_range"),
        ),
        sa.ForeignKeyConstraint(
            ["checked_by_user_id"], ["users.id"],
            name=op.f("fk_food_safety_checks_checked_by_user_id_users"), ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["donation_id"], ["donations.id"],
            name=op.f("fk_food_safety_checks_donation_id_donations"), ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_food_safety_checks")),
    )
    with op.batch_alter_table("food_safety_checks") as batch:
        batch.create_index(batch.f("ix_food_safety_checks_donation_id"), ["donation_id"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("food_safety_checks") as batch:
        batch.drop_index(batch.f("ix_food_safety_checks_donation_id"))
    op.drop_table("food_safety_checks")

    with op.batch_alter_table("rescue_records") as batch:
        batch.drop_column("recipients_served")

    with op.batch_alter_table("donations") as batch:
        batch.drop_constraint(batch.f("fk_donations_matched_ngo_id_ngos"), type_="foreignkey")
        batch.drop_index(batch.f("ix_donations_matched_ngo_id"))
        batch.drop_column("matched_at")
        batch.drop_column("matched_ngo_id")

    _swap_status_constraints(
        NEW, OLD,
        {"picked_up": "collected", "delivered": "completed", "matched": "available", "rejected": "cancelled"},
    )
