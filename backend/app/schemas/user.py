from pydantic import BaseModel, ConfigDict

from app.enums import UserRole


class Token(BaseModel):
    """Response of POST /api/auth/login (the format FastAPI's OAuth2 password flow expects)."""

    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    """The logged-in user, from GET /api/auth/me. The frontend uses `role` to decide what to show."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str
    role: UserRole


class UserSummary(BaseModel):
    """Who created / last updated a record."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str
