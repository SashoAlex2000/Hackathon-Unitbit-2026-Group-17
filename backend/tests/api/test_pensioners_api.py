"""Pensioners CRUD over HTTP against the real database: status codes, server-set fields, the SQL filters.

Permissions are in test_permissions_api.py; the detailed validation rules are unit-tested (test_schemas.py).
"""

from datetime import UTC, datetime, timedelta
from urllib.parse import quote

import pytest

from tests.api.helpers import pensioner_body


def test_create_returns_201_with_the_fields_the_server_sets(client, auth, users):
    response = client.post("/api/pensioners", json=pensioner_body(full_name="  Нов Човек  "), headers=auth("volunteer1"))
    assert response.status_code == 201
    created = response.json()
    assert created["full_name"] == "Нов Човек"
    assert created["status"] == "new"
    author = {"id": users["volunteer1"].id, "username": "volunteer1", "full_name": "Борис Ангелов"}
    assert created["created_by"] == author and created["updated_by"] == author
    assert created["schedule"] == [{"day": "fri", "start": "09:00", "end": "11:00"}]
    assert created["created_at"] and created["updated_at"]


def test_get_by_id(client, auth, make_pensioner):
    pensioner = make_pensioner("staff", full_name="Мария Иванова")
    response = client.get(f"/api/pensioners/{pensioner.id}", headers=auth("staff"))
    assert response.status_code == 200
    assert response.json()["full_name"] == "Мария Иванова"


def test_get_missing_is_404(client, auth):
    response = client.get("/api/pensioners/999999", headers=auth("staff"))
    assert response.status_code == 404
    assert response.json() == {"detail": "Pensioner not found"}


def test_put_replaces_the_record_and_updates_updated_at(client, auth):
    created = client.post("/api/pensioners", json=pensioner_body(), headers=auth("volunteer1")).json()
    response = client.put(f"/api/pensioners/{created['id']}", headers=auth("volunteer1"),
                          json=pensioner_body(full_name="Друго Име", help_reasons=["company"], schedule=[], notes=""))
    assert response.status_code == 200
    updated = response.json()
    assert (updated["full_name"], updated["help_reasons"], updated["schedule"], updated["notes"]) == ("Друго Име", ["company"], [], None)
    assert updated["created_at"] == created["created_at"]
    assert datetime.fromisoformat(updated["updated_at"]) > datetime.fromisoformat(created["updated_at"])


def test_delete_then_404(client, auth, make_pensioner):
    pensioner = make_pensioner("staff")
    assert client.delete(f"/api/pensioners/{pensioner.id}", headers=auth("staff")).status_code == 204
    assert client.get(f"/api/pensioners/{pensioner.id}", headers=auth("staff")).status_code == 404


def test_list_is_newest_first(client, auth, make_pensioner):
    now = datetime.now(UTC)
    older = make_pensioner("staff", full_name="По-стар", created_at=now - timedelta(days=3))
    newer = make_pensioner("staff", full_name="По-нов", created_at=now - timedelta(days=1))
    ids = [p["id"] for p in client.get("/api/pensioners", headers=auth("staff")).json()]
    assert ids == [newer.id, older.id]


# --- filters (run as SQL: ILIKE, array containment, enum) -----------------------------------------


@pytest.fixture
def filter_data(make_pensioner):
    return {
        "ivan": make_pensioner("staff", full_name="Иван Петров", city="София", help_reasons=["company", "shopping"]),
        "maria": make_pensioner("staff", full_name="Мария Иванова", city="Пловдив", help_reasons=["prepared_food"],
                                status="exported"),
        "percent": make_pensioner("staff", full_name="100% Тест", city="Варна"),
    }


def names(client, auth, query: str) -> set[str]:
    response = client.get(f"/api/pensioners?{query}", headers=auth("staff"))
    assert response.status_code == 200
    return {p["full_name"] for p in response.json()}


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        (f"city={quote('софия')}", {"Иван Петров"}),  # exact city, ignoring case (Cyrillic)
        (f"q={quote('иван')}", {"Иван Петров", "Мария Иванова"}),  # part of the name, ignoring case
        (f"q={quote('%')}", {"100% Тест"}),  # % is a literal character, not a wildcard
        ("help_reason=shopping", {"Иван Петров"}),  # records that include this reason
        ("status=exported", {"Мария Иванова"}),
        (f"city={quote('софия')}&q={quote('петров')}", {"Иван Петров"}),  # filters combine
        ("city=&help_reason=&status=&q=", {"Иван Петров", "Мария Иванова", "100% Тест"}),  # blank = no filter
    ],
)
def test_filters(client, auth, filter_data, query, expected):
    assert names(client, auth, query) == expected


def test_unknown_filter_value_is_422(client, auth):
    assert client.get("/api/pensioners?help_reason=money", headers=auth("staff")).status_code == 422


# --- validation at the HTTP level (a sample; all rules are unit-tested) --------------------------


@pytest.mark.parametrize(
    "overrides",
    [{"status": "exported"}, {"created_by": 1}, {"help_reasons": []},
     {"schedule": [{"day": "tue", "start": "10:00", "end": "12:00"}, {"day": "tue", "start": "11:00", "end": "13:00"}]}],
    ids=["status in body", "created_by in body", "no help reasons", "overlapping slots"],
)
def test_invalid_body_is_422_and_nothing_is_created(client, auth, overrides):
    response = client.post("/api/pensioners", json=pensioner_body(**overrides), headers=auth("staff"))
    assert response.status_code == 422
    assert client.get("/api/pensioners", headers=auth("staff")).json() == []


def test_schedule_error_points_at_the_schedule_field(client, auth):
    slots = [{"day": "tue", "start": "10:00", "end": "12:00"}, {"day": "tue", "start": "11:00", "end": "13:00"}]
    error = client.post("/api/pensioners", json=pensioner_body(schedule=slots), headers=auth("staff")).json()["detail"][0]
    assert error["loc"] == ["body", "schedule"]
    assert "overlapping slots on tue" in error["msg"]
