"""POST /api/export over HTTP against the real database: access, file content, marking as exported."""

import codecs
import csv
import io
import re
from urllib.parse import quote

import openpyxl
import pytest

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@pytest.fixture
def records(make_pensioner):
    return {
        "sofia": make_pensioner("volunteer1", full_name="Иван Петров", city="София"),
        "varna": make_pensioner("volunteer2", full_name="Мария Иванова", city="Варна", consent_given=False,
                                status="exported"),
        "plovdiv": make_pensioner("staff", full_name="Петър Колев", city="Пловдив", phone="0888123456",
                                  notes="=1+1", help_reasons=["company", "prepared_food"]),
    }


def export(client, auth, query="", user="staff"):
    return client.post(f"/api/export{query}", headers=auth(user))


# --- access ---------------------------------------------------------------------------------------


def test_volunteer_gets_403_even_when_nothing_would_match(client, auth, records):
    for query in ("", f"?city={quote('Никъде')}"):
        response = export(client, auth, query, user="volunteer1")
        assert response.status_code == 403
        assert response.json() == {"detail": "Only staff can export"}


def test_unknown_format_is_422(client, auth, records):
    assert export(client, auth, "?format=pdf").status_code == 422


def test_export_is_post_only(client, auth, records):
    assert client.get("/api/export", headers=auth("staff")).status_code == 405


def test_nothing_matching_is_404(client, auth, records):
    response = export(client, auth, f"?q={quote('няма-такъв')}")
    assert response.status_code == 404
    assert response.json() == {"detail": "No records match these filters"}


# --- the files ------------------------------------------------------------------------------------


def test_xlsx_export_of_everything(client, auth, records):
    response = export(client, auth)
    assert response.status_code == 200
    assert response.headers["content-type"] == XLSX
    assert re.fullmatch(r'attachment; filename="pomogni-export-\d{4}-\d{2}-\d{2}-\d{4}-UTC\.xlsx"',
                        response.headers["content-disposition"])
    assert response.headers["x-export-count"] == "3"  # also the exported one and the one without consent

    sheet = openpyxl.load_workbook(io.BytesIO(response.content)).active
    rows = list(sheet.iter_rows(values_only=True))
    assert rows[0][1:4] == ("Име", "Адрес", "Град")
    assert [row[3] for row in rows[1:]] == ["Варна", "Пловдив", "София"]  # sorted by city
    assert [row[8] for row in rows[1:]] == ["Не", "Да", "Да"]  # consent column
    assert rows[2][5] == "Компания, Готова храна"
    assert sheet["E3"].value == "0888123456" and sheet["E3"].data_type == "s"  # leading zero kept
    assert sheet["H3"].value == "=1+1" and sheet["H3"].data_type == "s"  # stored as text, not a formula


def test_csv_export(client, auth, records):
    response = export(client, auth, "?format=csv")
    assert response.status_code == 200
    assert response.headers["content-type"] == "text/csv; charset=utf-8"
    assert response.headers["content-disposition"].endswith('-UTC.csv"')
    assert response.content.startswith(codecs.BOM_UTF8)
    rows = list(csv.reader(io.StringIO(response.content.decode("utf-8-sig")), delimiter=";"))
    assert rows[0][:4] == ["ID", "Име", "Адрес", "Град"]
    assert [row[3] for row in rows[1:]] == ["Варна", "Пловдив", "София"]
    assert rows[2][7] == "'=1+1"  # formula guard


# --- marking as exported --------------------------------------------------------------------------


def test_only_the_exported_records_are_marked_and_updated_at_is_kept(client, auth, records):
    before = {p["id"]: p for p in client.get("/api/pensioners", headers=auth("staff")).json()}
    response = export(client, auth, f"?city={quote('софия')}")
    assert response.headers["x-export-count"] == "1"
    after = {p["id"]: p for p in client.get("/api/pensioners", headers=auth("staff")).json()}

    assert after[records["sofia"].id]["status"] == "exported"
    assert after[records["plovdiv"].id]["status"] == "new"  # not in this export
    for pensioner_id, pensioner in after.items():  # an export isn't an edit
        assert pensioner["updated_at"] == before[pensioner_id]["updated_at"]
        assert pensioner["updated_by"] == before[pensioner_id]["updated_by"]


def test_after_exporting_everything_nothing_is_new(client, auth, records):
    export(client, auth)
    assert client.get("/api/pensioners?status=new", headers=auth("staff")).json() == []
