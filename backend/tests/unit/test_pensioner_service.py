"""PensionerService business rules, with a fake repository (no database).

Permissions: volunteers see and edit only their own records (others get the same 404 as a missing
record), only staff delete (403, checked before the lookup), only staff change consent (403).
"""

import pytest

from app.enums import PensionerStatus
from app.schemas.pensioner import PensionerFilters, PensionerIn
from app.services.errors import NotFoundError, PermissionDeniedError
from app.services.pensioner_service import PensionerService
from tests.unit.fakes import FakePensionerRepository, make_pensioner


def body(**overrides) -> PensionerIn:
    data = {"full_name": "Нов Човек", "address": "ул. Нова 2", "city": "Варна",
            "help_reasons": ["shopping"], "schedule": [{"day": "fri", "start": "09:00", "end": "11:00"}],
            "consent_given": False, **overrides}
    return PensionerIn.model_validate(data)


@pytest.fixture
def records(staff, volunteer1, volunteer2):
    return {
        "own": make_pensioner(1, volunteer1),
        "other": make_pensioner(2, volunteer2),
        "by_staff": make_pensioner(3, staff),
    }


@pytest.fixture
def repo(records):
    return FakePensionerRepository(*records.values())


@pytest.fixture
def service(repo):
    return PensionerService(repo)


# --- list -----------------------------------------------------------------------------------------


def test_volunteer_list_is_limited_to_own_records(service, repo, volunteer1, records):
    assert service.list_pensioners(PensionerFilters(), volunteer1) == [records["own"]]
    assert repo.find_filters["owner_id"] == volunteer1.id


def test_staff_list_has_no_owner_filter(service, repo, staff):
    assert len(service.list_pensioners(PensionerFilters(), staff)) == 3
    assert repo.find_filters["owner_id"] is None


def test_list_passes_the_filters_to_the_repository_as_plain_strings(service, repo, staff):
    filters = PensionerFilters(city="София", help_reason="company", status="new", q="ив")
    service.list_pensioners(filters, staff)
    assert repo.find_filters == {"city": "София", "help_reason": "company", "status": "new", "q": "ив", "owner_id": None}
    assert type(repo.find_filters["help_reason"]) is str


# --- get ------------------------------------------------------------------------------------------


def test_volunteer_gets_own_record(service, volunteer1, records):
    assert service.get_pensioner(1, volunteer1) is records["own"]


@pytest.mark.parametrize("pensioner_id", [2, 3, 999], ids=["other volunteer's", "staff-created", "missing"])
def test_volunteer_gets_the_same_404_for_others_and_missing_records(service, volunteer1, pensioner_id):
    with pytest.raises(NotFoundError, match="^Pensioner not found$"):
        service.get_pensioner(pensioner_id, volunteer1)


def test_staff_gets_any_record(service, staff, records):
    assert service.get_pensioner(2, staff) is records["other"]


# --- create ---------------------------------------------------------------------------------------


def test_create_sets_server_fields_from_the_logged_in_user(service, repo, volunteer1):
    created = service.create_pensioner(body(), volunteer1)
    assert created.status == PensionerStatus.NEW
    assert created.created_by is volunteer1
    assert created.updated_by is volunteer1
    assert created.help_reasons == ["shopping"]
    assert created.schedule == [{"day": "fri", "start": "09:00", "end": "11:00"}]
    assert "add" in repo.calls


def test_volunteer_cannot_create_with_consent(service, repo, volunteer1):
    with pytest.raises(PermissionDeniedError, match="^Only staff can change consent$"):
        service.create_pensioner(body(consent_given=True), volunteer1)
    assert "add" not in repo.calls


def test_staff_can_create_with_consent(service, staff):
    assert service.create_pensioner(body(consent_given=True), staff).consent_given is True


# --- update ---------------------------------------------------------------------------------------


def test_volunteer_updates_own_record(service, repo, volunteer1, records):
    updated = service.update_pensioner(1, body(full_name="Променено Име", consent_given=True), volunteer1)
    assert updated.full_name == "Променено Име"
    assert updated.updated_by is volunteer1
    assert "save" in repo.calls


def test_volunteer_cannot_update_another_volunteers_record(service, repo, volunteer1, records):
    with pytest.raises(NotFoundError):
        service.update_pensioner(2, body(consent_given=True), volunteer1)
    assert records["other"].full_name == "Тест Тестов"
    assert "save" not in repo.calls


def test_staff_edit_keeps_the_creator(service, staff, volunteer1, records):
    updated = service.update_pensioner(1, body(consent_given=True), staff)
    assert updated.created_by is volunteer1
    assert updated.updated_by is staff


def test_volunteer_cannot_change_consent(service, repo, volunteer1, records):
    # records["own"] has consent_given=True; the volunteer tries to remove it
    with pytest.raises(PermissionDeniedError, match="^Only staff can change consent$"):
        service.update_pensioner(1, body(full_name="Променено Име", consent_given=False), volunteer1)
    assert records["own"].full_name == "Тест Тестов"
    assert records["own"].consent_given is True
    assert "save" not in repo.calls


def test_staff_can_change_consent(service, staff):
    assert service.update_pensioner(1, body(consent_given=False), staff).consent_given is False


# --- delete ---------------------------------------------------------------------------------------


@pytest.mark.parametrize("pensioner_id", [1, 2, 999], ids=["own", "other volunteer's", "missing"])
def test_volunteer_cannot_delete_and_the_record_is_never_looked_up(service, repo, volunteer1, pensioner_id):
    with pytest.raises(PermissionDeniedError, match="^Only staff can delete records$"):
        service.delete_pensioner(pensioner_id, volunteer1)
    assert repo.calls == []  # so the 403 can't reveal whether the id exists
    assert len(repo.rows) == 3


def test_staff_deletes(service, repo, staff):
    service.delete_pensioner(2, staff)
    assert 2 not in repo.rows


def test_staff_deleting_a_missing_record_gets_404(service, staff):
    with pytest.raises(NotFoundError):
        service.delete_pensioner(999, staff)
