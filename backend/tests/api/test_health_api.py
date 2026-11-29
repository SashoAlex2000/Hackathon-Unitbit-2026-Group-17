"""GET /api/health: public, and honest about the database."""

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.db import get_db
from app.main import app


def test_health_is_public_and_ok(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_is_503_when_the_database_is_unreachable(client):
    unreachable = create_engine("postgresql+psycopg://nobody:nothing@127.0.0.1:1/none", connect_args={"connect_timeout": 2})

    def broken_db():
        with Session(unreachable) as session:
            yield session

    app.dependency_overrides[get_db] = broken_db
    try:
        response = client.get("/api/health")
    finally:
        app.dependency_overrides.clear()
        unreachable.dispose()
    assert response.status_code == 503
    assert response.json() == {"detail": "Database unavailable"}
