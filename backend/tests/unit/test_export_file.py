"""Building the export file: Bulgarian content, sorting, CSV and .xlsx details, formula-injection guard."""

import codecs
import csv
import io

import openpyxl
import pytest

from app.services.export_file import HEADERS, export_rows, to_csv, to_xlsx
from tests.unit.fakes import make_pensioner


@pytest.fixture
def ivan(volunteer1):
    return make_pensioner(
        1, volunteer1, full_name="Иван Петров", city="София", phone="02 000 0101",
        help_reasons=["company", "shopping"], notes="Живее сам.", consent_given=True,
        schedule=[{"day": "thu", "start": "15:00", "end": "17:00"}, {"day": "mon", "start": "10:00", "end": "12:00"}],
    )


def test_header_row_is_bulgarian():
    assert HEADERS == ["ID", "Име", "Адрес", "Град", "Телефон", "Нужда от помощ", "График", "Бележки", "Съгласие"]


def test_row_values_are_in_bulgarian_with_the_schedule_in_week_order(ivan):
    assert export_rows([ivan]) == [[
        1, "Иван Петров", "ул. Тестова 1", "София", "02 000 0101",
        "Компания, Пазаруване", "Пн 10:00-12:00, Чт 15:00-17:00", "Живее сам.", "Да",
    ]]


def test_missing_values_are_empty_and_no_consent_is_не(volunteer1):
    row = export_rows([make_pensioner(2, volunteer1, help_reasons=["prepared_food"], consent_given=False)])[0]
    assert row[4] == "" and row[6] == "" and row[7] == ""
    assert row[5] == "Готова храна"
    assert row[8] == "Не"


def test_rows_are_sorted_by_city_then_name_ignoring_case(volunteer1):
    pensioners = [
        make_pensioner(1, volunteer1, city="София", full_name="Борис"),
        make_pensioner(2, volunteer1, city="варна", full_name="Яна"),
        make_pensioner(3, volunteer1, city="София", full_name="ангел"),
        make_pensioner(4, volunteer1, city="Бургас", full_name="Пею"),
    ]
    assert [row[0] for row in export_rows(pensioners)] == [4, 2, 3, 1]


# --- CSV ------------------------------------------------------------------------------------------


def _read_csv(content: bytes) -> list[list[str]]:
    return list(csv.reader(io.StringIO(content.decode("utf-8-sig")), delimiter=";"))


def test_csv_is_utf8_with_bom_semicolons_and_windows_line_endings(ivan):
    content = to_csv(export_rows([ivan]))
    assert content.startswith(codecs.BOM_UTF8)
    assert b"\r\n" in content
    rows = _read_csv(content)
    assert rows[0] == HEADERS
    assert rows[1][:4] == ["1", "Иван Петров", "ул. Тестова 1", "София"]


@pytest.mark.parametrize("value", ["=HYPERLINK(\"http://evil.example\")", "+359 88 123 4567", "-нужда", "@SUM(A1)"])
def test_csv_neutralises_values_that_excel_would_run_as_formulas(volunteer1, value):
    row = _read_csv(to_csv(export_rows([make_pensioner(1, volunteer1, notes=value)])))[1]
    assert row[7] == "'" + value


def test_csv_leaves_normal_values_unchanged(volunteer1):
    row = _read_csv(to_csv(export_rows([make_pensioner(1, volunteer1, phone="0888123456", notes="Нормален текст")])))[1]
    assert row[4] == "0888123456"
    assert row[7] == "Нормален текст"


# --- .xlsx ----------------------------------------------------------------------------------------


@pytest.fixture
def sheet(volunteer1):
    pensioners = [make_pensioner(1, volunteer1, phone="0888123456", notes="=HYPERLINK(\"http://evil.example\")")]
    return openpyxl.load_workbook(io.BytesIO(to_xlsx(export_rows(pensioners)))).active


def test_xlsx_layout(sheet):
    assert sheet.title == "Пенсионери"
    assert [cell.value for cell in sheet[1]] == HEADERS
    assert sheet["A1"].font.bold
    assert sheet.freeze_panes == "A2"  # header row stays visible
    assert sheet.auto_filter.ref == "A1:I2"  # filter buttons on every column


def test_xlsx_stores_text_as_text_so_formulas_dont_run_and_leading_zeros_stay(sheet):
    phone, note = sheet["E2"], sheet["H2"]
    assert phone.value == "0888123456" and phone.data_type == "s"
    assert note.value == "=HYPERLINK(\"http://evil.example\")" and note.data_type == "s"
    assert sheet["A2"].value == 1  # the id stays a number
