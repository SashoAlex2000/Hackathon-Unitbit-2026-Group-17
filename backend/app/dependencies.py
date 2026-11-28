"""FastAPI dependencies shared by several routers."""

from typing import Annotated

from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.repositories.user_repository import UserRepository
from app.services.auth_service import AuthService

# Reads "Authorization: Bearer <token>" (401 "Not authenticated" if it's missing).
# tokenUrl makes the Authorize button on /docs log in through our login endpoint.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def get_auth_service(db: Annotated[Session, Depends(get_db)]) -> AuthService:
    return AuthService(UserRepository(db))


def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    auth: Annotated[AuthService, Depends(get_auth_service)],
) -> User:
    """The logged-in user, or 401. Add it to a route (or a whole router) to require login."""
    return auth.user_from_token(token)


CurrentUser = Annotated[User, Depends(get_current_user)]
