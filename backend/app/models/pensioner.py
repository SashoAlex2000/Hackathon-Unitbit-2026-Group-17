from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text, func, text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.enums import PensionerStatus
from app.models.enum_type import pg_enum
from app.models.user import User


class Pensioner(Base):
    """A pensioner who needs help. `Mapped[str]` = NOT NULL, `Mapped[str | None]` = nullable."""

    __tablename__ = "pensioners"

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(200))
    address: Mapped[str] = mapped_column(String(300))
    city: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str | None] = mapped_column(String(30))
    # Allowed values (company, shopping, prepared_food) are enforced by the API schema.
    help_reasons: Mapped[list[str]] = mapped_column(ARRAY(String(20)))
    # A list of {"day": "mon", "start": "10:00", "end": "12:00"}. Shape enforced by the API schema.
    schedule: Mapped[list[dict[str, str]]] = mapped_column(
        JSONB, default=list, server_default=text("'[]'::jsonb")
    )
    notes: Mapped[str | None] = mapped_column(Text)
    consent_given: Mapped[bool]
    status: Mapped[PensionerStatus] = mapped_column(
        pg_enum(PensionerStatus, "pensioner_status"),
        default=PensionerStatus.NEW,
        server_default=PensionerStatus.NEW.value,
    )

    # Who created / last changed the record. Set by the server from the logged-in user, never from
    # the request body. The DB columns are `created_by` / `updated_by` (user ids); in Python the
    # ids are `created_by_id` / `updated_by_id` and `created_by` / `updated_by` are the User objects.
    created_by_id: Mapped[int] = mapped_column("created_by", ForeignKey("users.id"))
    updated_by_id: Mapped[int] = mapped_column("updated_by", ForeignKey("users.id"))
    # lazy="joined": the users are loaded in the same query as the pensioners (no extra query per row).
    created_by: Mapped[User] = relationship(foreign_keys=[created_by_id], lazy="joined", innerjoin=True)
    updated_by: Mapped[User] = relationship(foreign_keys=[updated_by_id], lazy="joined", innerjoin=True)

    # Set by the database, never by the client.
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
