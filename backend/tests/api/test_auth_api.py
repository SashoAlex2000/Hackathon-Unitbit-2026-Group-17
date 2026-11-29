"""Login (POST /api/auth/login), the current user (GET /api/auth/me) and 401 on protected routes."""

import pytest
from sqlalchemy import update

from app.db import SessionLocal
from app.models import User
from app.security import read_access_token
from tests.api.helpers import DEMO_PASSWORD, pensioner_body


def login(client, username, password=DEMO_PASSWORD):
    return client.post("/api/auth/login", data={"username": username, "password": password})


def test_login_returns_a_bearer_token_for_the_user(client, users):
    response = login(client, "staff")
    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"
    assert read_access_token(response.json()["access_token"]) == users["staff"].id


def test_login_needs_form_fields_not_json(client, users):
    response = client.post("/api/auth/login", json={"username": "staff", "password": DEMO_PASSWORD})
    assert response.status_code == 422


@pytest.mark.parametrize(("username", "password"), [("staff", "wrong-password"), ("nobody", DEMO_PASSWORD)],
                         ids=["wrong password", "unknown user"])
def test_failed_logins_look_the_same(client, users, username, password):
    response = login(client, username, password)
    assert response.status_code == 401
    assert response.json() == {"detail": "Incorrect username or password"}
    assert response.headers["www-authenticate"] == "Bearer"


def test_me_returns_the_logged_in_user(client, users, auth):
    response = client.get("/api/auth/me", headers=auth("volunteer1"))
    assert response.status_code == 200
    assert response.json() == {"id": users["volunteer1"].id, "username": "volunteer1",
                               "full_name": "Борис Ангелов", "role": "volunteer"}


@pytest.mark.parametrize(
    ("method", "path"),
    [("GET", "/api/auth/me"), ("GET", "/api/pensioners"), ("GET", "/api/pensioners/1"), ("POST", "/api/pensioners"),
     ("PUT", "/api/pensioners/1"), ("DELETE", "/api/pensioners/1"), ("POST", "/api/export")],
)
def test_protected_routes_need_a_token(client, users, method, path):
    body = pensioner_body() if method in ("POST", "PUT") and "pensioners" in path else None
    response = client.request(method, path, json=body)
    assert response.status_code == 401
    assert response.json() == {"detail": "Not authenticated"}
    assert response.headers["www-authenticate"] == "Bearer"


def test_invalid_token_is_rejected(client, users):
    response = client.get("/api/pensioners", headers={"Authorization": "Bearer not-a-token"})
    assert response.status_code == 401
    assert response.json() == {"detail": "Could not validate credentials"}


def test_deactivated_user_is_locked_out_at_once(client, users, auth):
    token_from_before = auth("volunteer2")
    with SessionLocal() as session:
        session.execute(update(User).where(User.username == "volunteer2").values(is_active=False))
        session.commit()
    assert login(client, "volunteer2").status_code == 401
    assert client.get("/api/pensioners", headers=token_from_before).status_code == 401
