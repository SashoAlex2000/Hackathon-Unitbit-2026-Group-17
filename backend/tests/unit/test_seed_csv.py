"""Reading the seed CSVs: the real files, and clear errors (file + row + problem) for broken ones.

No database: the CSVs are read and validated BEFORE the database is touched.
"""

from collections import Counter
from datetime import UTC, datetime

import pytest
from sqlalchemy.exc import OperationalError

from app import seed
from app.enums import UserRole
from app.models import User
from app.seed import PENSIONERS_CSV, USERS_CSV, SeedDataError, read_pensioners_csv, read_users_csv

NOW = datetime(2026, 11, 28, 12, 0, tzinfo=UTC)
USERS = {name: User(username=name) for name in ("staff", "volunteer1", "volunteer2")}
P_HEADER = "full_name;address;city;phone;help_reasons;schedule;notes;consent_given;status;days_ago;created_by"
P_ROW = ("Иван Петров;ул. Шипка 12, ет. 3;София;02 000 0101;company|shopping;"
         "mon 10:00-12:00|thu 15:00-17:00;Живее сам.;true;new;45;volunteer1")
U_HEADER = "username;full_name;role;password"
U_ROW = "staff;Елица Маринова;staff;demo1234"


def write(tmp_path, *lines: str):
    path = tmp_path / "data.csv"
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return path


# --- the real seed files --------------------------------------------------------------------------


def test_real_users_csv_loads_with_hashed_passwords():
    users = read_users_csv(USERS_CSV)
    assert [(u.username, u.role) for u in users] == [
        ("staff", UserRole.STAFF), ("volunteer1", UserRole.VOLUNTEER), ("volunteer2", UserRole.VOLUNTEER)]
    assert all(u.password_hash.startswith("$argon2id$") for u in users)


def test_real_pensioners_csv_loads_and_has_the_planned_demo_data():
    pensioners = read_pensioners_csv(PENSIONERS_CSV, NOW, USERS)
    assert len(pensioners) == 20
    assert Counter(p.created_by.username for p in pensioners) == {"volunteer2": 10, "volunteer1": 8, "staff": 2}
    # the planted duplicates were entered by the OTHER volunteer
    creators = {p.full_name: p.created_by.username for p in pensioners}
    assert creators["Иван Петров Георгиев"] == "volunteer1"
    assert creators["иван петров  георгиев"] == "volunteer2"


# --- a good row and lenient variants ---------------------------------------------------------------


def test_row_is_converted(tmp_path):
    [p] = read_pensioners_csv(write(tmp_path, P_HEADER, P_ROW), NOW, USERS)
    assert p.full_name == "Иван Петров"
    assert p.help_reasons == ["company", "shopping"]
    assert p.schedule == [{"day": "mon", "start": "10:00", "end": "12:00"}, {"day": "thu", "start": "15:00", "end": "17:00"}]
    assert p.created_at == datetime(2026, 10, 14, 12, 0, tzinfo=UTC)  # 45 days before NOW
    assert p.created_by is USERS["volunteer1"] and p.updated_by is USERS["volunteer1"]


def test_lenient_variants_are_accepted(tmp_path):
    row = P_ROW.replace("mon 10:00-12:00", "Mon 9:00 - 12:00").replace(";true;new;", ";TRUE;;")
    [p] = read_pensioners_csv(write(tmp_path, P_HEADER, row), NOW, USERS)
    assert p.schedule[0] == {"day": "mon", "start": "09:00", "end": "12:00"}
    assert p.consent_given is True
    assert p.status == "new"


def test_columns_in_any_order(tmp_path):
    header, row = P_HEADER.split(";"), P_ROW.split(";")
    reordered = [";".join(reversed(header)), ";".join(reversed(row))]
    [p] = read_pensioners_csv(write(tmp_path, *reordered), NOW, USERS)
    assert p.full_name == "Иван Петров"


# --- broken pensioners.csv rows: the message names the row (Excel numbering) and the problem -------


@pytest.mark.parametrize(
    ("broken_row", "message"),
    [
        (P_ROW.replace("mon 10:00-12:00", "mon 12:00-10:00"), "schedule.0: start must be before end"),
        (P_ROW.replace("thu 15:00-17:00", "mon 11:00-13:00"), "overlapping slots on mon"),
        (P_ROW.replace("mon 10:00-12:00", "monday 10-12"), 'is not in the form "mon 10:00-12:00"'),
        (P_ROW.replace("mon 10:00", "xyz 10:00"), "schedule.0.day"),
        (P_ROW.replace("company|shopping", "company|money"), "help_reasons.1"),
        (P_ROW.replace("company|shopping", ""), "help_reasons"),
        (P_ROW.replace(";true;new;", ";maybe;new;"), "consent_given"),
        (P_ROW.replace(";true;new;", ";true;sent;"), 'status: "sent" is not one of: new, exported'),
        (P_ROW.replace(";new;45;", ";new;-3;"), 'days_ago: "-3" is not a whole number'),
        (P_ROW.replace(";volunteer1", ";volunteer9"), 'created_by: "volunteer9" is not a username in users.csv'),
        (P_ROW.replace("ет. 3", "ет. 3; вход Б"), "too many cells"),
        (";".join(P_ROW.split(";")[:5]), "too few cells"),
    ],
    ids=["start after end", "overlap", "slot format", "unknown day", "unknown reason", "no reasons",
         "consent not a bool", "unknown status", "negative days_ago", "unknown creator", "too many cells", "too few cells"],
)
def test_broken_pensioner_row_names_the_row_and_the_problem(tmp_path, broken_row, message):
    with pytest.raises(SeedDataError) as error:
        read_pensioners_csv(write(tmp_path, P_HEADER, P_ROW, broken_row), NOW, USERS)
    assert "data.csv, row 3: " in str(error.value)
    assert message in str(error.value)


def test_missing_column_is_reported(tmp_path):
    with pytest.raises(SeedDataError, match=r"missing: \['notes'\]"):
        read_pensioners_csv(write(tmp_path, P_HEADER.replace(";notes", ""), P_ROW), NOW, USERS)


def test_wrong_separator_gets_a_hint(tmp_path):
    with pytest.raises(SeedDataError, match='Is the separator ";"'):
        read_pensioners_csv(write(tmp_path, P_HEADER.replace(";", ","), P_ROW.replace(";", ",")), NOW, USERS)


# --- broken users.csv rows ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("broken_row", "message"),
    [
        (U_ROW, 'username: "staff" appears twice'),
        ("boss;Шеф;admin;demo1234", "role"),
        ("vol3;Трети;volunteer;123", "password"),
        ("Vol3;Трети;volunteer;demo1234", "username"),
    ],
    ids=["duplicate username", "unknown role", "short password", "capitals in username"],
)
def test_broken_user_row_names_the_row_and_the_problem(tmp_path, broken_row, message):
    with pytest.raises(SeedDataError) as error:
        read_users_csv(write(tmp_path, U_HEADER, U_ROW, broken_row))
    assert "data.csv, row 3: " in str(error.value)
    assert message in str(error.value)


# --- the command: a broken file stops it before the database is touched ---------------------------


def test_seed_command_with_a_broken_file_exits_without_changing_the_database(tmp_path, monkeypatch):
    broken = write(tmp_path, P_HEADER, P_ROW.replace("mon 10:00-12:00", "mon 12:00-10:00"))
    monkeypatch.setattr(seed, "PENSIONERS_CSV", broken)
    with pytest.raises(SystemExit) as stop:
        seed.main()
    assert "Seed FAILED, the database was not changed." in str(stop.value.code)
    assert "row 2: schedule.0: start must be before end" in str(stop.value.code)


def test_empty_file_is_reported(tmp_path):
    empty = tmp_path / "empty.csv"
    empty.write_text("", encoding="utf-8")
    with pytest.raises(SeedDataError, match="is empty"):
        read_users_csv(empty)


def test_seed_command_explains_an_unreachable_database(monkeypatch):
    def unreachable():
        raise OperationalError("SELECT 1", {}, Exception("connection refused"))

    monkeypatch.setattr(seed, "reset_and_seed", unreachable)
    with pytest.raises(SystemExit) as stop:
        seed.main()
    assert "Seed FAILED: connection refused" in str(stop.value.code)
    assert "docker compose up -d db" in str(stop.value.code)
