"""In-memory stand-ins for the repositories and small object builders, for testing the services
without a database. The fake repository also records which methods were called, so a test can
check e.g. that a record was never even looked up."""

from itertools import count
from typing import Any

from app.enums import PensionerStatus, UserRole
from app.models import Pensioner, User


def make_user(user_id: int, username: str, role: UserRole = UserRole.VOLUNTEER, **fields: Any) -> User:
    values = {"full_name": username.title(), "password_hash": "not-a-real-hash", "is_active": True, **fields}
    return User(id=user_id, username=username, role=role, **values)


def make_pensioner(pensioner_id: int, owner: User, **fields: Any) -> Pensioner:
    """A pensioner that isn't in any database. created_by_id is set too, as if loaded from the DB."""
    values = {
        "full_name": "Тест Тестов",
        "address": "ул. Тестова 1",
        "city": "София",
        "phone": None,
        "help_reasons": ["company"],
        "schedule": [],
        "notes": None,
        "consent_given": True,
        "status": PensionerStatus.NEW,
        **fields,
    }
    return Pensioner(
        id=pensioner_id,
        created_by_id=owner.id,
        updated_by_id=owner.id,
        created_by=owner,
        updated_by=owner,
        **values,
    )


class FakePensionerRepository:
    """Same methods as PensionerRepository, but keeps the records in a dict."""

    def __init__(self, *pensioners: Pensioner) -> None:
        self.rows = {p.id: p for p in pensioners}
        self.calls: list[str] = []
        self.find_filters: dict[str, Any] | None = None
        self.exported_ids: list[int] | None = None
        self._next_id = count(1000)

    def find(self, *, owner_id: int | None = None, **filters: Any) -> list[Pensioner]:
        # Only the owner filter is applied here; the other filters are SQL, tested in the API tests.
        self.calls.append("find")
        self.find_filters = {**filters, "owner_id": owner_id}
        return [p for p in self.rows.values() if owner_id is None or p.created_by_id == owner_id]

    def get(self, pensioner_id: int) -> Pensioner | None:
        self.calls.append("get")
        return self.rows.get(pensioner_id)

    def add(self, pensioner: Pensioner) -> Pensioner:
        self.calls.append("add")
        pensioner.id = next(self._next_id)
        self.rows[pensioner.id] = pensioner
        return pensioner

    def save(self, pensioner: Pensioner) -> Pensioner:
        self.calls.append("save")
        return pensioner

    def delete(self, pensioner: Pensioner) -> None:
        self.calls.append("delete")
        del self.rows[pensioner.id]

    def mark_exported(self, pensioner_ids: list[int]) -> None:
        self.calls.append("mark_exported")
        self.exported_ids = list(pensioner_ids)


class FakeUserRepository:
    """Same methods as UserRepository, but keeps the users in a dict."""

    def __init__(self, *users: User) -> None:
        self.by_id = {user.id: user for user in users}

    def get(self, user_id: int) -> User | None:
        return self.by_id.get(user_id)

    def get_by_username(self, username: str) -> User | None:
        return next((user for user in self.by_id.values() if user.username == username), None)
