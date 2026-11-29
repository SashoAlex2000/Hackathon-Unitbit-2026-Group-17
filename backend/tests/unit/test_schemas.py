"""The API's input validation (Pydantic schemas): what the backend accepts from the browser."""

import pytest
from pydantic import ValidationError

from app.enums import ExportFormat
from app.schemas.pensioner import ExportParams, PensionerFilters, PensionerIn, ScheduleSlot

VALID = {
    "full_name": "Иван Петров",
    "address": "ул. Шипка 12",
    "city": "София",
    "phone": "02 000 0101",
    "help_reasons": ["company", "shopping"],
    "schedule": [{"day": "mon", "start": "10:00", "end": "12:00"}],
    "notes": "Живее сам.",
    "consent_given": False,
}
REMOVE = object()  # marks a key to delete from VALID


def body(**overrides):
    data = {**VALID, **overrides}
    return {key: value for key, value in data.items() if value is not REMOVE}


def test_valid_body_is_accepted():
    data = PensionerIn.model_validate(body())
    assert data.full_name == "Иван Петров"
    assert data.schedule[0].start.hour == 10


def test_text_is_trimmed_and_blank_optional_fields_become_null():
    data = PensionerIn.model_validate(body(full_name="  Иван Петров  ", phone="   ", notes=""))
    assert data.full_name == "Иван Петров"
    assert data.phone is None
    assert data.notes is None


def test_schedule_is_optional_and_defaults_to_empty():
    assert PensionerIn.model_validate(body(schedule=REMOVE)).schedule == []


@pytest.mark.parametrize(
    "overrides",
    [
        pytest.param({"help_reasons": []}, id="no help reasons"),
        pytest.param({"help_reasons": ["company", "company"]}, id="duplicate help reasons"),
        pytest.param({"help_reasons": ["money"]}, id="unknown help reason"),
        pytest.param({"schedule": [{"day": "mon", "start": "10:00", "end": "10:00"}]}, id="start == end"),
        pytest.param({"schedule": [{"day": "mon", "start": "12:00", "end": "10:00"}]}, id="start after end"),
        pytest.param({"schedule": [{"day": "tue", "start": "10:00", "end": "12:00"},
                                   {"day": "tue", "start": "11:00", "end": "13:00"}]}, id="overlapping slots"),
        pytest.param({"schedule": [{"day": "tue", "start": "10:00", "end": "12:00"}] * 2}, id="identical slots"),
        pytest.param({"schedule": [{"day": "mon", "start": "10:00:30", "end": "12:00"}]}, id="seconds in time"),
        pytest.param({"schedule": [{"day": "mon", "start": "10:00+02:00", "end": "12:00"}]}, id="time zone in time"),
        pytest.param({"schedule": [{"day": "monday", "start": "10:00", "end": "12:00"}]}, id="unknown day"),
        pytest.param({"schedule": [{"day": "mon", "start": "10:00", "end": "12:00", "x": 1}]}, id="extra key in slot"),
        pytest.param({"status": "exported"}, id="status in body"),
        pytest.param({"id": 1}, id="id in body"),
        pytest.param({"created_by": 1}, id="created_by in body"),
        pytest.param({"foo": "bar"}, id="unknown field"),
        pytest.param({"full_name": "   "}, id="blank full_name"),
        pytest.param({"city": REMOVE}, id="missing city"),
        pytest.param({"consent_given": REMOVE}, id="missing consent"),
        pytest.param({"phone": "call me"}, id="letters in phone"),
        pytest.param({"full_name": "А" * 201}, id="full_name too long"),
        pytest.param({"address": "А" * 301}, id="address too long"),
        pytest.param({"city": "А" * 101}, id="city too long"),
        pytest.param({"notes": "x" * 2001}, id="notes too long"),
    ],
)
def test_invalid_body_is_rejected(overrides):
    with pytest.raises(ValidationError):
        PensionerIn.model_validate(body(**overrides))


def test_slots_that_only_touch_are_allowed():
    slots = [{"day": "mon", "start": "10:00", "end": "12:00"}, {"day": "mon", "start": "12:00", "end": "14:00"}]
    assert len(PensionerIn.model_validate(body(schedule=slots)).schedule) == 2


def test_same_times_on_different_days_are_allowed():
    slots = [{"day": "mon", "start": "10:00", "end": "12:00"}, {"day": "tue", "start": "10:00", "end": "12:00"}]
    assert len(PensionerIn.model_validate(body(schedule=slots)).schedule) == 2


def test_overlap_error_names_the_day_and_both_slots():
    slots = [{"day": "tue", "start": "10:00", "end": "12:00"}, {"day": "tue", "start": "11:00", "end": "13:00"}]
    with pytest.raises(ValidationError) as error:
        PensionerIn.model_validate(body(schedule=slots))
    assert "overlapping slots on tue: 10:00-12:00 and 11:00-13:00" in str(error.value)


def test_schedule_times_are_returned_as_hours_and_minutes():
    slot = ScheduleSlot.model_validate({"day": "thu", "start": "15:00:00", "end": "17:00"})
    assert slot.model_dump(mode="json") == {"day": "thu", "start": "15:00", "end": "17:00"}


def test_filters_ignore_blank_values():
    filters = PensionerFilters.model_validate({"city": "", "help_reason": " ", "status": "", "q": "  "})
    assert filters.model_dump() == {"city": None, "help_reason": None, "status": None, "q": None}


def test_filters_reject_unknown_enum_values():
    with pytest.raises(ValidationError):
        PensionerFilters.model_validate({"help_reason": "money"})
    with pytest.raises(ValidationError):
        PensionerFilters.model_validate({"status": "sent"})


def test_export_params_default_to_xlsx_and_reject_unknown_formats():
    assert ExportParams.model_validate({}).format == ExportFormat.XLSX
    assert ExportParams.model_validate({"format": "csv", "city": "София"}).format == ExportFormat.CSV
    with pytest.raises(ValidationError):
        ExportParams.model_validate({"format": "pdf"})
