"""The database reset (app/seed.py) against the real test database."""

import pytest
from psycopg.errors import LockNotAvailable
from sqlalchemy import func, select, text
from sqlalchemy.exc import OperationalError

from app import seed
from app.db import SessionLocal, engine
from app.models import Pensioner, User


def counts() -> tuple[int, int]:
    with SessionLocal() as session:
        return session.scalar(select(func.count(User.id))), session.scalar(select(func.count(Pensioner.id)))


def test_reset_inserts_the_csv_data():
    assert seed.reset_and_seed() == (3, 20)
    assert counts() == (3, 20)
    with SessionLocal() as session:
        hashes = session.scalars(select(User.password_hash)).all()
    assert all(h.startswith("$argon2id$") for h in hashes)


def test_reset_replaces_everything_and_gives_the_same_result_every_time(make_pensioner):
    make_pensioner("staff", full_name="Запис преди нулирането")
    seed.reset_and_seed()
    seed.reset_and_seed()
    assert counts() == (3, 20)
    with SessionLocal() as session:
        assert session.scalar(select(func.min(Pensioner.id))) == 1  # tables recreated, ids start again
        assert session.scalar(select(Pensioner).where(Pensioner.full_name == "Запис преди нулирането")) is None


def test_reset_gives_up_when_the_tables_are_in_use_and_changes_nothing(monkeypatch):
    seed.reset_and_seed()
    monkeypatch.setattr(seed, "LOCK_TIMEOUT", "500ms")  # instead of 5 s, to keep the test fast
    with engine.connect() as other_connection:
        # An open transaction that has read the table (like an uncommitted DBeaver session)
        other_connection.execute(text("SELECT count(*) FROM pensioners"))
        with pytest.raises(OperationalError) as error:
            seed.reset_and_seed()
        assert isinstance(error.value.orig, LockNotAvailable)
        other_connection.rollback()
    assert counts() == (3, 20)


def test_seed_command_explains_a_lock(monkeypatch):
    seed.reset_and_seed()
    monkeypatch.setattr(seed, "LOCK_TIMEOUT", "500ms")
    with engine.connect() as other_connection:
        other_connection.execute(text("SELECT count(*) FROM pensioners"))
        with pytest.raises(SystemExit) as stop:
            seed.main()
        other_connection.rollback()
    assert "another connection is using the tables (waited 500ms)" in str(stop.value.code)
    assert "DBeaver" in str(stop.value.code)


def test_seed_command_reports_what_it_inserted(capsys):
    seed.main()
    assert capsys.readouterr().out.strip() == "Database reset: 3 users and 20 synthetic pensioners inserted."
