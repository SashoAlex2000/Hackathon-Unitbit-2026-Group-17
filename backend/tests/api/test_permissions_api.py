"""Who may see and do what, over HTTP against the real database.

| Action           | volunteer                        | staff |
| list, view, edit | only own (others: same 404)      | all   |
| delete           | 403 (before the lookup)          | yes   |
| change consent   | 403                              | yes   |
"""

from urllib.parse import quote

import pytest

from tests.api.helpers import pensioner_body


@pytest.fixture
def records(make_pensioner):
    return {
        "v1_sofia": make_pensioner("volunteer1", city="София"),
        "v1_varna": make_pensioner("volunteer1", city="Варна"),
        "v2": make_pensioner("volunteer2"),
        "v2_b": make_pensioner("volunteer2"),
        "v2_c": make_pensioner("volunteer2"),
        "staff": make_pensioner("staff"),
    }


def ids(response) -> set[int]:
    assert response.status_code == 200
    return {p["id"] for p in response.json()}


def test_each_role_sees_the_right_records(client, auth, records):
    assert ids(client.get("/api/pensioners", headers=auth("staff"))) == {p.id for p in records.values()}
    assert ids(client.get("/api/pensioners", headers=auth("volunteer1"))) == {records["v1_sofia"].id, records["v1_varna"].id}
    assert len(ids(client.get("/api/pensioners", headers=auth("volunteer2")))) == 3


def test_filters_work_within_own_records(client, auth, records):
    response = client.get(f"/api/pensioners?city={quote('софия')}", headers=auth("volunteer1"))
    assert ids(response) == {records["v1_sofia"].id}  # not volunteer2's or staff's Sofia records


@pytest.mark.parametrize("key", ["v2", "staff"], ids=["other volunteer's", "staff-created"])
def test_others_records_look_exactly_like_missing_ones(client, auth, records, key):
    other = client.get(f"/api/pensioners/{records[key].id}", headers=auth("volunteer1"))
    missing = client.get("/api/pensioners/999999", headers=auth("volunteer1"))
    assert other.status_code == missing.status_code == 404
    assert other.json() == missing.json() == {"detail": "Pensioner not found"}


def test_volunteer_cannot_edit_another_volunteers_record(client, auth, records):
    target = records["v2"].id
    before = client.get(f"/api/pensioners/{target}", headers=auth("staff")).json()
    response = client.put(f"/api/pensioners/{target}", json=pensioner_body(consent_given=True), headers=auth("volunteer1"))
    assert response.status_code == 404
    assert client.get(f"/api/pensioners/{target}", headers=auth("staff")).json() == before


@pytest.mark.parametrize("key", ["v1_sofia", "v2", None], ids=["own", "other volunteer's", "missing"])
def test_volunteer_cannot_delete_anything(client, auth, records, key):
    target = records[key].id if key else 999999
    response = client.delete(f"/api/pensioners/{target}", headers=auth("volunteer1"))
    assert response.status_code == 403
    assert response.json() == {"detail": "Only staff can delete records"}
    assert len(ids(client.get("/api/pensioners", headers=auth("staff")))) == 6


def test_staff_deletes_any_record_and_gets_404_for_missing(client, auth, records):
    assert client.delete(f"/api/pensioners/{records['v2'].id}", headers=auth("staff")).status_code == 204
    assert client.delete("/api/pensioners/999999", headers=auth("staff")).status_code == 404


def test_staff_edit_keeps_the_record_visible_to_its_volunteer(client, auth, records):
    target = records["v1_sofia"].id
    response = client.put(f"/api/pensioners/{target}", json=pensioner_body(notes="Проверено", consent_given=True),
                          headers=auth("staff"))
    assert response.status_code == 200
    seen = client.get(f"/api/pensioners/{target}", headers=auth("volunteer1")).json()
    assert seen["notes"] == "Проверено"
    assert (seen["created_by"]["username"], seen["updated_by"]["username"]) == ("volunteer1", "staff")


# --- consent: only staff record it ----------------------------------------------------------------


def test_volunteer_cannot_create_with_consent(client, auth, users):
    response = client.post("/api/pensioners", json=pensioner_body(consent_given=True), headers=auth("volunteer1"))
    assert response.status_code == 403
    assert response.json() == {"detail": "Only staff can change consent"}


def test_volunteer_cannot_change_consent_but_can_edit_other_fields(client, auth, records):
    target = records["v1_sofia"].id  # consent_given=True
    removed = client.put(f"/api/pensioners/{target}", json=pensioner_body(consent_given=False), headers=auth("volunteer1"))
    assert removed.status_code == 403
    kept = client.put(f"/api/pensioners/{target}", json=pensioner_body(city="Русе", consent_given=True),
                      headers=auth("volunteer1"))
    assert kept.status_code == 200 and kept.json()["city"] == "Русе"


def test_staff_sets_consent(client, auth, users):
    response = client.post("/api/pensioners", json=pensioner_body(consent_given=True), headers=auth("staff"))
    assert response.status_code == 201 and response.json()["consent_given"] is True
