"""Setup for the API tests: FastAPI's TestClient + a real PostgreSQL test database.

- The test database (`pomogni_test`) is created if it doesn't exist, and its tables are recreated
  once per test run (so changes to the models always apply).
- Before EVERY test all tables are emptied (TRUNCATE): each test starts from an empty database,
  and every request commits for real, exactly as in production.
- TestClient sends real HTTP requests into the app in the same process (no server, no network):
  routing, login, validation, service, repository and SQL all run.

Needs the `db` container: `docker compose up -d db` (locally) or the running stack (in Docker).
"""

from collections.abc import Callable, Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app.db import Base, SessionLocal, engine
from app.enums import PensionerStatus, UserRole
from app.main import app
from app.models import Pensioner, User
from app.security import create_access_token, hash_password
from tests.api.helpers import DEMO_PASSWORD

ACCOUNTS = {
    "staff": ("Елица Маринова", UserRole.STAFF),
    "volunteer1": ("Борис Ангелов", UserRole.VOLUNTEER),
    "volunteer2": ("Десислава Петрова", UserRole.VOLUNTEER),
}


def _create_test_database_if_missing() -> None:
    url = engine.url
    # Safety net: the tables are emptied before every test, so never run against a non-test database.
    assert url.database.endswith("_test"), f"refusing to run the API tests against {url.database!r}"
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    try:
        with admin.connect() as connection:
            exists = connection.scalar(text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": url.database})
            if not exists:
                connection.execute(text(f'CREATE DATABASE "{url.database}"'))
    finally:
        admin.dispose()


@pytest.fixture(scope="session", autouse=True)
def test_database() -> None:
    _create_test_database_if_missing()
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)


@pytest.fixture(autouse=True)
def empty_tables(test_database: None) -> None:
    tables = ", ".join(table.name for table in Base.metadata.sorted_tables)
    with engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


@pytest.fixture(scope="session")
def client(test_database: None) -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def password_hash() -> str:
    return hash_password(DEMO_PASSWORD)  # Argon2 is slow on purpose: hash once per test run


@pytest.fixture
def users(empty_tables: None, password_hash: str) -> dict[str, User]:
    """The three demo accounts (staff, volunteer1, volunteer2), all with the password demo1234."""
    accounts = {
        username: User(username=username, full_name=full_name, role=role, password_hash=password_hash)
        for username, (full_name, role) in ACCOUNTS.items()
    }
    with SessionLocal() as session:
        session.add_all(accounts.values())
        session.commit()
    return accounts


@pytest.fixture
def auth(users: dict[str, User]) -> Callable[[str], dict[str, str]]:
    """auth("volunteer1") -> the Authorization header for that user (token made directly, no login call)."""

    def headers(username: str) -> dict[str, str]:
        return {"Authorization": f"Bearer {create_access_token(users[username].id)}"}

    return headers


@pytest.fixture
def make_pensioner(users: dict[str, User]) -> Callable[..., Pensioner]:
    """Insert a pensioner straight into the database: make_pensioner("volunteer1", city="Варна")."""

    def make(owner: str = "volunteer1", **fields: Any) -> Pensioner:
        values = {
            "full_name": "Тест Тестов",
            "address": "ул. Тестова 1",
            "city": "София",
            "help_reasons": ["company"],
            "schedule": [],
            "consent_given": True,
            "status": PensionerStatus.NEW,
            **fields,
        }
        with SessionLocal() as session:
            user = session.get(User, users[owner].id)
            pensioner = Pensioner(**values, created_by=user, updated_by=user)
            session.add(pensioner)
            session.commit()
            session.refresh(pensioner)
            return pensioner

    return make

