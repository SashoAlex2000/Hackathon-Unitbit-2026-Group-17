"""Login and token checks."""

from app.models import User
from app.repositories.user_repository import UserRepository
from app.security import create_access_token, hash_password, read_access_token, verify_password
from app.services.errors import AuthenticationError

# One message for every failed login, so it doesn't reveal whether the username exists.
LOGIN_FAILED = "Incorrect username or password"
TOKEN_INVALID = "Could not validate credentials"

# Checked against when the username doesn't exist, so an unknown username takes as long as a
# wrong password. Otherwise the response time would reveal which usernames exist.
_DUMMY_HASH = hash_password("dummy-password-only-used-for-timing")


class AuthService:
    def __init__(self, users: UserRepository) -> None:
        self.users = users

    def login(self, username: str, password: str) -> str:
        """Check the credentials and return a new access token. Raises AuthenticationError."""
        user = self.users.get_by_username(username)
        if user is None:
            verify_password(password, _DUMMY_HASH)
            raise AuthenticationError(LOGIN_FAILED)
        if not verify_password(password, user.password_hash) or not user.is_active:
            raise AuthenticationError(LOGIN_FAILED)
        return create_access_token(user.id)

    def user_from_token(self, token: str) -> User:
        """The active user the token belongs to. Raises AuthenticationError."""
        user_id = read_access_token(token)
        user = self.users.get(user_id) if user_id is not None else None
        if user is None or not user.is_active:
            raise AuthenticationError(TOKEN_INVALID)
        return user
