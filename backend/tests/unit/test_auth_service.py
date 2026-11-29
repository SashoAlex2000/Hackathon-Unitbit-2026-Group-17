"""AuthService: login and token checks, with a fake user repository (no database)."""

import pytest

from app.enums import UserRole
from app.security import create_access_token, hash_password, read_access_token
from app.services import auth_service
from app.services.auth_service import LOGIN_FAILED, TOKEN_INVALID, AuthService
from app.services.errors import AuthenticationError
from tests.unit.fakes import FakeUserRepository, make_user


@pytest.fixture(scope="module")
def password_hash():
    return hash_password("demo1234")  # Argon2 is slow on purpose: hash once for the module


@pytest.fixture
def active(password_hash):
    return make_user(1, "volunteer1", UserRole.VOLUNTEER, password_hash=password_hash)


@pytest.fixture
def inactive(password_hash):
    return make_user(2, "former", UserRole.VOLUNTEER, password_hash=password_hash, is_active=False)


@pytest.fixture
def auth(active, inactive):
    return AuthService(FakeUserRepository(active, inactive))


def test_login_returns_a_token_for_the_user(auth, active):
    assert read_access_token(auth.login("volunteer1", "demo1234")) == active.id


@pytest.mark.parametrize(
    ("username", "password"),
    [("volunteer1", "wrong-password"), ("nobody", "demo1234"), ("former", "demo1234")],
    ids=["wrong password", "unknown user", "inactive user"],
)
def test_every_failed_login_gets_the_same_message(auth, username, password):
    with pytest.raises(AuthenticationError) as error:
        auth.login(username, password)
    assert str(error.value) == LOGIN_FAILED == "Incorrect username or password"


def test_unknown_user_still_checks_a_password(auth, monkeypatch):
    # Without this, an unknown username would answer faster than a wrong password,
    # and the response time would reveal which usernames exist.
    checked = []
    real_verify = auth_service.verify_password

    def spy(password, password_hash):
        checked.append(password_hash)
        return real_verify(password, password_hash)

    monkeypatch.setattr(auth_service, "verify_password", spy)
    with pytest.raises(AuthenticationError):
        auth.login("nobody", "demo1234")
    assert checked == [auth_service._DUMMY_HASH]


def test_valid_token_gives_the_user(auth, active):
    assert auth.user_from_token(create_access_token(active.id)) is active


@pytest.mark.parametrize(
    "token",
    ["garbage", create_access_token(999), create_access_token(2)],
    ids=["invalid token", "user doesn't exist", "inactive user"],
)
def test_bad_tokens_are_rejected(auth, token):
    with pytest.raises(AuthenticationError) as error:
        auth.user_from_token(token)
    assert str(error.value) == TOKEN_INVALID
