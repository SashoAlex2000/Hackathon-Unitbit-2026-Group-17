"""Reset the database and fill it with synthetic data from the CSV files in app/seed_data/.

    uv run python -m app.seed      (locally, whenever you want a fresh database)

In Docker it runs automatically on every container start, before the server (see the Dockerfile CMD).
It is NOT run on `uvicorn --reload`, so saving a file never wipes the data.

!! It DROPS ALL TABLES. Synthetic data only: every name, address and phone number is made up.

Both files: one record per row, UTF-8 with or without BOM, separator ";", columns in any order.

users.csv:       username;full_name;role;password
- role:          volunteer / staff
- password:      DEMO password in plain text. Only its Argon2 hash is stored in the database.

pensioners.csv:  full_name;address;city;phone;help_reasons;schedule;notes;consent_given;status;days_ago;created_by
- help_reasons:  values separated by "|", e.g. company|shopping
- schedule:      slots separated by "|", each "day HH:MM-HH:MM", e.g. mon 10:00-12:00|thu 15:00-17:00
- empty cell:    phone/notes -> null, schedule -> no slots, status -> new
- consent_given: true / false
- days_ago:      how many days before the seed run the record was created (keeps the data looking recent)
- created_by:    a username from users.csv (also used as updated_by)
"""

import csv
import re
import sys
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import TypeVar

from psycopg.errors import LockNotAvailable
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app import models  # noqa: F401  (registers the tables in Base.metadata)
from app.db import Base, engine
from app.enums import PensionerStatus, UserRole
from app.models import Pensioner, User
from app.schemas.pensioner import PensionerIn
from app.security import hash_password

SEED_DIR = Path(__file__).parent / "seed_data"
USERS_CSV = SEED_DIR / "users.csv"
PENSIONERS_CSV = SEED_DIR / "pensioners.csv"

DELIMITER = ";"
LIST_SEPARATOR = "|"
USER_COLUMNS = ["username", "full_name", "role", "password"]
PENSIONER_COLUMNS = [
    "full_name", "address", "city", "phone", "help_reasons",
    "schedule", "notes", "consent_given", "status", "days_ago", "created_by",
]
# "mon 10:00-12:00" (spaces around "-" allowed, one-digit hours allowed)
SLOT_PATTERN = re.compile(r"^(\w+)\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$")

# A table can't be dropped while another connection uses it (e.g. an uncommitted DBeaver transaction).
# Without a limit the reset would wait forever; with it, it fails with a clear message.
LOCK_TIMEOUT = "5s"

T = TypeVar("T")


class SeedDataError(Exception):
    """A problem in a seed CSV file. The message names the file and the row."""


# --- reading any seed CSV ----------------------------------------------------------------------


def _read_csv(path: Path, columns: list[str], convert_row: Callable[[dict[str, str]], T]) -> list[T]:
    """Read ALL rows of a seed CSV and convert each with `convert_row`.

    Raises SeedDataError (file + row number + problem) on the first bad row.
    """
    # utf-8-sig: also accepts the BOM that Excel adds when saving as "CSV UTF-8".
    with path.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file, delimiter=DELIMITER)
        reader.fieldnames = _checked_columns(path, reader.fieldnames, columns)
        results = []
        for row in reader:
            try:
                results.append(convert_row(_cells(row)))
            except ValueError as exc:  # also catches pydantic's ValidationError
                # line_num = the row number as Excel shows it (the header is row 1).
                raise SeedDataError(f"{path.name}, row {reader.line_num}: {_describe(exc)}") from exc
    return results


def _checked_columns(path: Path, fieldnames: list[str] | None, columns: list[str]) -> list[str]:
    if not fieldnames:
        raise SeedDataError(f"{path.name} is empty (no header row)")
    found = [name.strip() for name in fieldnames]
    if sorted(found) == sorted(columns):  # any order, each column exactly once
        return found
    hint = f' Is the separator "{DELIMITER}"?' if len(found) == 1 else ""
    missing = [name for name in columns if name not in found]
    unknown = [name for name in found if name not in columns]
    raise SeedDataError(
        f"{path.name}: wrong header row.{hint}\n"
        f"  missing: {missing or 'none'}, unknown: {unknown or 'none'}\n"
        f"  expected these columns (any order): {DELIMITER.join(columns)}"
    )


def _cells(row: dict[str | None, str | None]) -> dict[str, str]:
    # csv.DictReader puts surplus cells under the key None, and fills missing cells with None.
    if None in row:
        raise ValueError(f'too many cells: a value containing "{DELIMITER}" must be in double quotes')
    if any(value is None for value in row.values()):
        raise ValueError("too few cells")
    return {name: value.strip() for name, value in row.items()}


def _describe(exc: ValueError) -> str:
    """A short, readable message, e.g. 'schedule.0: start must be before end'."""
    if isinstance(exc, ValidationError):
        return "; ".join(
            f"{'.'.join(str(part) for part in error['loc'])}: {error['msg'].removeprefix('Value error, ')}"
            for error in exc.errors()
        )
    return str(exc)


# --- users.csv ---------------------------------------------------------------------------------


class _UserRow(BaseModel):
    """Validation of one users.csv row (there is no API for creating users)."""

    model_config = ConfigDict(str_strip_whitespace=True)

    username: str = Field(pattern=r"^[a-z0-9._-]{3,50}$", description="lower-case letters, digits, . _ -")
    full_name: str = Field(min_length=1, max_length=200)
    role: UserRole
    password: str = Field(min_length=8)


def read_users_csv(path: Path) -> list[User]:
    """Read and validate users.csv. Passwords are hashed here; the plain text never reaches the DB."""
    seen: set[str] = set()

    def convert(cells: dict[str, str]) -> User:
        row = _UserRow.model_validate(cells)
        if row.username in seen:
            raise ValueError(f'username: "{row.username}" appears twice')
        seen.add(row.username)
        return User(
            username=row.username,
            full_name=row.full_name,
            role=row.role,
            password_hash=hash_password(row.password),
            is_active=True,
        )

    return _read_csv(path, USER_COLUMNS, convert)


# --- pensioners.csv ----------------------------------------------------------------------------


def read_pensioners_csv(path: Path, now: datetime, users: dict[str, User]) -> list[Pensioner]:
    """Read and validate pensioners.csv. `users` maps username -> User (for created_by).

    Each row goes through PensionerIn, the same validation as the API, so the seed
    data can't contain anything the API would reject.
    """

    def convert(cells: dict[str, str]) -> Pensioner:
        data = PensionerIn.model_validate(
            {
                "full_name": cells["full_name"],
                "address": cells["address"],
                "city": cells["city"],
                "phone": cells["phone"],  # empty -> None (done by the schema)
                "help_reasons": _split_list(cells["help_reasons"]),
                "schedule": [_parse_slot(slot) for slot in _split_list(cells["schedule"])],
                "notes": cells["notes"],  # empty -> None (done by the schema)
                "consent_given": cells["consent_given"],  # "true"/"false" -> bool (done by the schema)
            }
        )
        creator = _parse_creator(cells["created_by"], users)
        created_at = now - timedelta(days=_parse_days_ago(cells["days_ago"]))
        return Pensioner(
            **data.model_dump(mode="json"),
            status=_parse_status(cells["status"]),
            created_by=creator,
            updated_by=creator,
            created_at=created_at,
            updated_at=created_at,
        )

    return _read_csv(path, PENSIONER_COLUMNS, convert)


def _split_list(cell: str) -> list[str]:
    return [item.strip() for item in cell.split(LIST_SEPARATOR) if item.strip()]


def _parse_slot(slot: str) -> dict[str, str]:
    match = SLOT_PATTERN.match(slot)
    if match is None:
        raise ValueError(f'schedule: "{slot}" is not in the form "mon 10:00-12:00"')
    day, start, end = match.groups()
    # zfill: "9:00" -> "09:00". Day names and times are then checked by the schema.
    return {"day": day.lower(), "start": start.zfill(5), "end": end.zfill(5)}


def _parse_status(cell: str) -> PensionerStatus:
    if not cell:
        return PensionerStatus.NEW
    try:
        return PensionerStatus(cell.lower())
    except ValueError:
        allowed = ", ".join(status.value for status in PensionerStatus)
        raise ValueError(f'status: "{cell}" is not one of: {allowed}') from None


def _parse_days_ago(cell: str) -> int:
    if not cell.isdigit():
        raise ValueError(f'days_ago: "{cell}" is not a whole number of 0 or more')
    return int(cell)


def _parse_creator(cell: str, users: dict[str, User]) -> User:
    if cell not in users:
        raise ValueError(f'created_by: "{cell}" is not a username in {USERS_CSV.name}')
    return users[cell]


# --- resetting the database --------------------------------------------------------------------


def reset_and_seed() -> tuple[int, int]:
    """Drop all tables, create them again and insert the CSV data. Returns (users, pensioners).

    Both CSVs are read and validated BEFORE the database is touched, so a bad file can't leave
    an empty database. The reset itself runs in ONE transaction: if it fails, nothing changes.
    """
    users = read_users_csv(USERS_CSV)
    users_by_username = {user.username: user for user in users}
    pensioners = read_pensioners_csv(PENSIONERS_CSV, datetime.now(UTC), users_by_username)

    with Session(engine) as session, session.begin():
        session.execute(text(f"SET LOCAL lock_timeout = '{LOCK_TIMEOUT}'"))
        connection = session.connection()
        Base.metadata.drop_all(connection)
        Base.metadata.create_all(connection)
        session.add_all(users)
        session.add_all(pensioners)
    return len(users), len(pensioners)


def main() -> None:
    try:
        user_count, pensioner_count = reset_and_seed()
    except (SeedDataError, FileNotFoundError) as exc:
        sys.exit(f"Seed FAILED, the database was not changed.\n{exc}")
    except OperationalError as exc:
        if isinstance(exc.orig, LockNotAvailable):
            sys.exit(
                f"Seed FAILED: another connection is using the tables (waited {LOCK_TIMEOUT}).\n"
                "Commit or close it (e.g. an open DBeaver transaction) and run the seed again."
            )
        sys.exit(f"Seed FAILED: {exc.orig}\nIs the database running? Start it with: docker compose up -d db")
    print(f"Database reset: {user_count} users and {pensioner_count} synthetic pensioners inserted.")


if __name__ == "__main__":
    main()
