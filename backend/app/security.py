"""Password hashing and login tokens (JWT). Pure functions, no database access."""

from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash

from app.config import settings

# Argon2, the algorithm pwdlib recommends. The hash includes a random salt and the cost settings.
_password_hash = PasswordHash.recommended()


def hash_password(password: str) -> str:
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return _password_hash.verify(password, password_hash)


def create_access_token(user_id: int) -> str:
    """A signed token that says "this is user <id>" until it expires (8 h).

    It holds only the user id: the user (role, is_active) is loaded from the database on
    every request, so deactivating a user or changing a role takes effect immediately.
    """
    expires_at = datetime.now(UTC) + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {"sub": str(user_id), "exp": expires_at}
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def read_access_token(token: str) -> int | None:
    """The user id from a valid token, or None if the token is invalid, tampered with or expired."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret,
            # Accept ONLY our algorithm, so a token claiming e.g. "alg": "none" is rejected.
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "exp"]},
        )
        return int(payload["sub"])
    except (jwt.InvalidTokenError, ValueError):
        return None
