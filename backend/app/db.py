"""Database engine, session factory and the declarative Base for the models."""

from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

# pool_pre_ping: check a pooled connection before using it, so a restarted DB doesn't cause errors.
# connect_timeout: give up after 5 s if the DB is unreachable, instead of hanging.
engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    connect_args={"connect_timeout": 5},
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    """Parent class of all SQLAlchemy models (tables)."""


def get_db() -> Iterator[Session]:
    """FastAPI dependency: one DB session per request, closed when the request ends."""
    with SessionLocal() as session:
        yield session
