"""HTTP layer for login."""

from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordRequestForm

from app.dependencies import CurrentUser, get_auth_service
from app.models import User
from app.schemas.user import Token, UserOut
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=Token)
def login(
    form: Annotated[OAuth2PasswordRequestForm, Depends()],
    auth: Annotated[AuthService, Depends(get_auth_service)],
) -> Token:
    """Form fields `username` and `password` (not JSON). 401 if the login is wrong."""
    return Token(access_token=auth.login(form.username, form.password))


@router.get("/me", response_model=UserOut)
def me(current_user: CurrentUser) -> User:
    """The logged-in user, so the frontend knows what to show for their role."""
    return current_user
