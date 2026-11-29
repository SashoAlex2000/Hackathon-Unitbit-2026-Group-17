"""Fixtures for the unit tests: users that exist only in memory (no database)."""

import pytest

from app.enums import UserRole
from app.models import User
from tests.unit.fakes import make_user


@pytest.fixture
def staff() -> User:
    return make_user(1, "staff", UserRole.STAFF)


@pytest.fixture
def volunteer1() -> User:
    return make_user(2, "volunteer1")


@pytest.fixture
def volunteer2() -> User:
    return make_user(3, "volunteer2")
