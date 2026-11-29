"""Shared test setup. pytest loads this file BEFORE any test module.

It points the whole app at a SEPARATE database, "<app database>_test" (normally `pomogni_test`),
before any app module creates its database engine. So the tests never touch the demo data.
The test database lives on the same PostgreSQL server: 127.0.0.1:5432 locally, `db:5432` in Docker.

Unit tests (tests/unit) never connect to it, so they also run without Docker.
"""

from sqlalchemy.engine import make_url

from app.config import settings

_url = make_url(settings.database_url)
if not _url.database.endswith("_test"):
    _url = _url.set(database=f"{_url.database}_test")
settings.database_url = _url.render_as_string(hide_password=False)
