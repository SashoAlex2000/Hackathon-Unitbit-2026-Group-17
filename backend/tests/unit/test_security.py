"""Password hashing and login tokens."""

import time
from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.config import settings
from app.security import create_access_token, hash_password, read_access_token, verify_password


def _token(payload: dict, secret: str = settings.jwt_secret, algorithm: str = "HS256") -> str:
    return jwt.encode(payload, secret, algorithm=algorithm)


def _in(minutes: int) -> datetime:
    return datetime.now(UTC) + timedelta(minutes=minutes)


def test_password_is_hashed_with_argon2_and_verifies():
    password_hash = hash_password("demo1234")
    assert password_hash.startswith("$argon2id$")
    assert "demo1234" not in password_hash
    assert verify_password("demo1234", password_hash)
    assert not verify_password("wrong-password", password_hash)


def test_same_password_gives_different_hashes():
    # A random salt per hash: equal passwords can't be spotted in the database.
    assert hash_password("demo1234") != hash_password("demo1234")


def test_token_round_trip_holds_only_user_id_and_expiry():
    token = create_access_token(42)
    assert read_access_token(token) == 42
    payload = jwt.decode(token, options={"verify_signature": False})
    assert set(payload) == {"sub", "exp"}
    assert payload["sub"] == "42"


def test_token_expires_after_8_hours():
    payload = jwt.decode(create_access_token(1), options={"verify_signature": False})
    hours_left = (payload["exp"] - time.time()) / 3600
    assert 7.99 < hours_left <= 8


@pytest.mark.parametrize(
    "token",
    [
        pytest.param("not-a-token", id="garbage"),
        pytest.param(_token({"sub": "1", "exp": _in(-1)}), id="expired"),
        pytest.param(_token({"sub": "1", "exp": _in(60)}, secret="another-secret-another-secret-another!"), id="other secret"),
        pytest.param(_token({"sub": "1", "exp": _in(60)}, secret=None, algorithm="none"), id="alg none"),
        pytest.param(_token({"sub": "1"}), id="no exp"),
        pytest.param(_token({"exp": _in(60)}), id="no sub"),
        pytest.param(_token({"sub": "abc", "exp": _in(60)}), id="sub not a number"),
    ],
)
def test_invalid_tokens_are_rejected(token):
    assert read_access_token(token) is None


def test_tampered_token_is_rejected():
    header, _payload, signature = create_access_token(2).split(".")
    forged_payload = jwt.utils.base64url_encode(b'{"sub":"1","exp":9999999999}').decode()
    assert read_access_token(f"{header}.{forged_payload}.{signature}") is None
