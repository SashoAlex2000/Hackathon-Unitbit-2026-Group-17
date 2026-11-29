"""ExportService business rules, with a fake repository (no database)."""

import codecs
import re

import pytest

from app.enums import PensionerStatus
from app.schemas.pensioner import ExportParams
from app.services import export_service
from app.services.errors import NotFoundError, PermissionDeniedError
from app.services.export_service import ExportService
from tests.unit.fakes import FakePensionerRepository, make_pensioner


@pytest.fixture
def repo(staff, volunteer1, volunteer2):
    return FakePensionerRepository(
        make_pensioner(1, volunteer1),
        make_pensioner(2, volunteer2, consent_given=False),  # exported too: consent is not an export gate
        make_pensioner(3, staff, status=PensionerStatus.EXPORTED),  # exported again: status doesn't limit it
    )


def test_volunteer_cannot_export_and_nothing_is_read(repo, volunteer1):
    with pytest.raises(PermissionDeniedError, match="^Only staff can export$"):
        ExportService(repo).export(ExportParams(), volunteer1)
    assert repo.calls == []


def test_exports_all_matching_records_whatever_their_status_or_consent(repo, staff):
    file = ExportService(repo).export(ExportParams(), staff)
    assert file.count == 3
    assert repo.exported_ids == [1, 2, 3]


def test_xlsx_file(repo, staff):
    file = ExportService(repo).export(ExportParams(format="xlsx"), staff)
    assert file.media_type == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    assert re.fullmatch(r"pomogni-export-\d{4}-\d{2}-\d{2}-\d{4}-UTC\.xlsx", file.filename)
    assert file.content[:2] == b"PK"  # an .xlsx file is a zip archive


def test_csv_file(repo, staff):
    file = ExportService(repo).export(ExportParams(format="csv"), staff)
    assert file.media_type == "text/csv; charset=utf-8"
    assert file.filename.endswith("-UTC.csv")
    assert file.content.startswith(codecs.BOM_UTF8)


def test_filters_are_passed_on_without_the_format(repo, staff):
    ExportService(repo).export(ExportParams(city="София", format="csv"), staff)
    assert repo.find_filters == {"city": "София", "help_reason": None, "status": None, "q": None, "owner_id": None}


def test_nothing_to_export_gives_404_and_marks_nothing(staff):
    empty = FakePensionerRepository()
    with pytest.raises(NotFoundError, match="^No records match these filters$"):
        ExportService(empty).export(ExportParams(), staff)
    assert "mark_exported" not in empty.calls


def test_records_are_marked_only_after_the_file_is_built(repo, staff, monkeypatch):
    def broken_builder(rows):
        raise RuntimeError("disk full")

    monkeypatch.setattr(export_service, "to_xlsx", broken_builder)
    with pytest.raises(RuntimeError):
        ExportService(repo).export(ExportParams(), staff)
    assert "mark_exported" not in repo.calls
