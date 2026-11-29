"""Building the export file (.xlsx or CSV) from pensioners. Pure functions: no database, no HTTP.

The file goes to Bulgarian partner NGOs, so column names and values are in Bulgarian.

Formula injection: a cell starting with = + - @ can be run as a formula when the file is opened
in Excel (e.g. a note "=HYPERLINK(...)"). The .xlsx writer stores every text cell as plain text;
the CSV writer puts an apostrophe in front of such values (the usual OWASP mitigation).
"""

import csv
import io
from collections.abc import Iterable

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font
from openpyxl.utils import get_column_letter

from app.enums import HelpReason, Weekday
from app.models import Pensioner

HEADERS = ["ID", "Име", "Адрес", "Град", "Телефон", "Нужда от помощ", "График", "Бележки", "Съгласие"]
COLUMN_WIDTHS = [6, 30, 36, 16, 18, 30, 34, 45, 10]

HELP_REASON_LABELS = {
    HelpReason.COMPANY: "Компания",
    HelpReason.SHOPPING: "Пазаруване",
    HelpReason.PREPARED_FOOD: "Готова храна",
}
DAY_LABELS = {
    Weekday.MON: "Пн", Weekday.TUE: "Вт", Weekday.WED: "Ср", Weekday.THU: "Чт",
    Weekday.FRI: "Пт", Weekday.SAT: "Сб", Weekday.SUN: "Нд",
}
DAY_ORDER = {day: index for index, day in enumerate(Weekday)}

CSV_DELIMITER = ";"  # what Excel with Bulgarian regional settings expects
FORMULA_START = ("=", "+", "-", "@", "\t", "\r")

Cell = str | int
Row = list[Cell]


def export_rows(pensioners: Iterable[Pensioner]) -> list[Row]:
    """One row per pensioner, sorted by city, then name (what the sourcing department groups by)."""
    ordered = sorted(pensioners, key=lambda p: (p.city.casefold(), p.full_name.casefold(), p.id))
    return [
        [
            p.id,
            p.full_name,
            p.address,
            p.city,
            p.phone or "",
            ", ".join(HELP_REASON_LABELS[HelpReason(reason)] for reason in p.help_reasons),
            _schedule_text(p.schedule),
            p.notes or "",
            "Да" if p.consent_given else "Не",
        ]
        for p in ordered
    ]


def _schedule_text(schedule: list[dict[str, str]]) -> str:
    """[{"day": "thu", ...}, {"day": "mon", ...}] -> "Пн 10:00-12:00, Чт 15:00-17:00" (week order)."""
    slots = sorted(schedule, key=lambda slot: (DAY_ORDER[Weekday(slot["day"])], slot["start"]))
    return ", ".join(f"{DAY_LABELS[Weekday(slot['day'])]} {slot['start']}-{slot['end']}" for slot in slots)


def to_xlsx(rows: list[Row]) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Пенсионери"
    sheet.append(HEADERS)
    for row in rows:
        sheet.append(row)
    for cells in sheet.iter_rows(min_row=2):
        for cell in cells:
            if isinstance(cell.value, str):
                # Plain text, never a formula, and phone numbers keep their leading zero.
                cell.data_type = "s"
                cell.alignment = Alignment(vertical="top", wrap_text=True)
    for cell in sheet[1]:
        cell.font = Font(bold=True)
    sheet.freeze_panes = "A2"  # the header row stays visible when scrolling
    sheet.auto_filter.ref = sheet.dimensions  # filter buttons on every column
    for index, width in enumerate(COLUMN_WIDTHS, start=1):
        sheet.column_dimensions[get_column_letter(index)].width = width
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def to_csv(rows: list[Row]) -> bytes:
    """UTF-8 with BOM and ";" so Excel (Bulgarian settings) opens it with readable Cyrillic."""
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=CSV_DELIMITER, lineterminator="\r\n")
    writer.writerow(HEADERS)
    writer.writerows([[_csv_safe(value) for value in row] for row in rows])
    return buffer.getvalue().encode("utf-8-sig")


def _csv_safe(value: Cell) -> Cell:
    if isinstance(value, str) and value.startswith(FORMULA_START):
        return "'" + value
    return value
