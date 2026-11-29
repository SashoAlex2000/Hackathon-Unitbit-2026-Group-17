"""Database access for pensioners: SQLAlchemy queries only, no business rules."""

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.enums import PensionerStatus
from app.models import Pensioner


class PensionerRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def find(
        self,
        *,
        city: str | None = None,
        help_reason: str | None = None,
        status: str | None = None,
        q: str | None = None,
        owner_id: int | None = None,
    ) -> list[Pensioner]:
        """All pensioners matching the filters (None = no filter), newest first.

        owner_id: only records created by this user (used for volunteers).
        """
        statement = select(Pensioner)
        if owner_id is not None:
            statement = statement.where(Pensioner.created_by_id == owner_id)
        if city is not None:
            statement = statement.where(func.lower(Pensioner.city) == func.lower(city))
        if help_reason is not None:
            # PostgreSQL: help_reasons @> ARRAY['company']  (the array contains this value)
            statement = statement.where(Pensioner.help_reasons.contains([help_reason]))
        if status is not None:
            statement = statement.where(Pensioner.status == status)
        if q is not None:
            # lower(full_name) LIKE '%' || lower(q) || '%'; autoescape makes % and _ in q literal.
            statement = statement.where(Pensioner.full_name.icontains(q, autoescape=True))
        statement = statement.order_by(Pensioner.created_at.desc(), Pensioner.id.desc())
        return list(self.session.scalars(statement))

    def get(self, pensioner_id: int) -> Pensioner | None:
        return self.session.get(Pensioner, pensioner_id)

    def add(self, pensioner: Pensioner) -> Pensioner:
        self.session.add(pensioner)
        return self._commit(pensioner)

    def save(self, pensioner: Pensioner) -> Pensioner:
        """Store changes made to a pensioner loaded from this repository."""
        return self._commit(pensioner)

    def mark_exported(self, pensioner_ids: list[int]) -> None:
        """Set status = exported for these records, in one UPDATE, and commit.

        updated_at is kept as it was (an export is not an edit of the record; without this,
        the column's onupdate would set it to now()). updated_by isn't touched either.
        """
        self.session.execute(
            update(Pensioner)
            .where(Pensioner.id.in_(pensioner_ids))
            .values(status=PensionerStatus.EXPORTED, updated_at=Pensioner.updated_at)
        )
        self.session.commit()

    def delete(self, pensioner: Pensioner) -> None:
        self.session.delete(pensioner)
        self.session.commit()

    def _commit(self, pensioner: Pensioner) -> Pensioner:
        self.session.commit()
        # Reload values set by the database (id, created_at, updated_at).
        self.session.refresh(pensioner)
        return pensioner
