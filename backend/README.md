# Backend: Pomogni Dnes API

FastAPI + SQLAlchemy 2 (synchronous) + PostgreSQL. Python 3.12, packages managed with [uv](https://docs.astral.sh/uv/).

- API docs (OpenAPI): http://localhost:8000/docs
- Health check: http://localhost:8000/api/health returns `{"status": "ok"}` when the API can reach the database (503 otherwise).

## Run everything in Docker

From the **repository root**:

```
docker compose up --build
```

This builds the backend image, starts PostgreSQL, waits until it is ready, resets the database with fresh
synthetic data, then starts the backend.
Stop with `Ctrl+C` (or `docker compose down`).

## Run the backend locally (development)

The database runs in Docker, the backend runs on your machine with auto-reload.

1. Start only the database (from the repository root). `-d` runs it in the background:
   ```
   docker compose up -d db
   ```
2. Start the backend (from `backend/`):
   ```
   uv run uvicorn app.main:app --reload
   ```
   `uv run` uses the project's environment in `backend/.venv` (created by `uv sync`).
   `--reload` restarts the server when you save a file.
3. Open http://localhost:8000/docs.

Stop the database with `docker compose stop db` (or `docker compose down` for everything).

> Port 8000 can be used by only one backend at a time. If the Docker backend is running,
> stop it first (`docker compose stop backend`) before starting the local one.

## Demo accounts

Seeded on every reset from `app/seed_data/users.csv`. **Demo passwords, synthetic data only.**

| Username | Role | Password | Sees in the seed data |
|---|---|---|---|
| `staff` | staff | `demo1234` | all 20 records |
| `volunteer1` | volunteer | `demo1234` | their own 8 records |
| `volunteer2` | volunteer | `demo1234` | their own 10 records |

**In `/docs`:** click **Authorize**, enter a username and password (leave the other fields empty), then *Authorize*.
Every *Try it out* call then sends the token.

## API

All routes are under `/api`. The full, always up-to-date description is at http://localhost:8000/docs.

| Method | Path | Login | Result |
|---|---|---|---|
| GET | `/api/health` | – | 200 `{"status": "ok"}`, or 503 if the database is unreachable |
| POST | `/api/auth/login` | – | **Form fields** `username`, `password` (not JSON). 200 `{"access_token": "...", "token_type": "bearer"}`, or 401 |
| GET | `/api/auth/me` | ✓ | 200 `{"id", "username", "full_name", "role"}` |
| GET | `/api/pensioners?city=&help_reason=&status=&q=` | ✓ | 200, list (newest first). All filters optional. Volunteers: own records only. |
| GET | `/api/pensioners/{id}` | ✓ | 200, or 404 (also for another volunteer's record) |
| POST | `/api/pensioners` | ✓ | 201 with the created record, or 422 |
| PUT | `/api/pensioners/{id}` | ✓ | 200 (full replacement), 404 or 422 |
| DELETE | `/api/pensioners/{id}` | ✓ staff | 204, 404, or 403 for volunteers |
| POST | `/api/export?format=xlsx\|csv&city=&help_reason=&status=&q=` | ✓ staff | 200 file download, 403 for volunteers, 404 if nothing matches. See *Export*. |

**Login (✓):** send `Authorization: Bearer <access_token>`. Without a valid token: 401.
- Tokens are valid for 8 hours; there are no refresh tokens. The token holds only the user id: the user is
  loaded on every request, so a deactivated user is locked out immediately.
- Every failed login gets the same 401 `Incorrect username or password` (unknown user, wrong password or inactive
  user), and an unknown username takes as long as a wrong password, so neither reveals which usernames exist.
- An invalid, tampered or expired token: 401 `Could not validate credentials`. Missing token: 401 `Not authenticated`.
- Records include `created_by` and `updated_by` as `{"id", "username", "full_name"}`, set from the token.

## Permissions

Enforced by the backend (in `services/pensioner_service.py`), whatever the frontend shows or hides.

| Action | `volunteer` | `staff` |
|---|---|---|
| Create a record | ✓ | ✓ |
| List, view, edit | only their own (`created_by` = them) | all |
| Change `consent_given` | – (403) | ✓ |
| Delete | – (403) | ✓ |
| Export | – (403) | ✓ |

- A volunteer asking for **another volunteer's record** (or a staff-created one) gets **404 `Pensioner not found`**,
  exactly like a record that doesn't exist, so record ids can't be probed.
- A volunteer **deleting** anything gets **403 `Only staff can delete records`**. The role is checked before the
  record is looked up, so the 403 doesn't reveal whether the id exists either.
- When staff edit a volunteer's record, only `updated_by` changes: the volunteer still sees it.
- The volunteer's list is filtered in the database query; the list filters work within their own records.
- **Consent** is gathered by the partner NGOs and reported to the law department, so only staff record it.
  A volunteer must send `consent_given: false` when creating, and the current value when editing (the form
  sends it back unchanged); a different value gets **403 `Only staff can change consent`**.

## Export

`POST /api/export` (staff only). POST, not GET, because it changes data: the exported records are marked as
`exported` (status = "sent to a partner at least once").

- **Always all records matching the filters**, whatever their status or consent: different partner NGOs can ask
  for the same records, and partners gather the consent themselves. No filters = all records.
- Filters: the same as the list (`city`, `help_reason`, `status`, `q`), plus `format=xlsx` (default) or `format=csv`.
- Response headers: `Content-Disposition: attachment; filename="pomogni-export-2026-11-28-1930-UTC.xlsx"` and
  `X-Export-Count: <number of records>`. 404 `No records match these filters` if nothing matches.
- The file is built before the records are marked, so a failed export marks nothing. Marking doesn't change
  `updated_at` / `updated_by` (an export isn't an edit).
- In `/docs`, *Try it out* on `POST /api/export` shows a **Download file** link.

**File content** (Bulgarian, for the partner NGOs), one row per pensioner, sorted by city then name:

| ID | Име | Адрес | Град | Телефон | Нужда от помощ | График | Бележки | Съгласие |
|---|---|---|---|---|---|---|---|---|
| 1 | Иван Петров Георгиев | ул. Шипка 12, … | София | 02 000 0101 | Компания, Пазаруване | Пн 10:00-12:00, Чт 15:00-17:00 | Живее сам… | Да |

- **.xlsx (for people)**: bold header row that stays visible when scrolling, filter buttons, column widths. All text
  is stored as text, so phone numbers keep their leading zero.
- **CSV (for other systems)**: UTF-8 with BOM and `;`, so Excel with Bulgarian settings shows the Cyrillic correctly.
  Excel still drops the leading zero of a phone number typed without spaces (e.g. `0888123456`): use .xlsx for people.
- **Formula injection** is blocked: a value starting with `=` `+` `-` `@` (e.g. a note `=HYPERLINK(...)`) would run as a
  formula in Excel. The .xlsx stores it as plain text; the CSV puts an apostrophe in front of it (`'+359 …`).

Validation rules (all enforced by the backend, whatever the frontend does):
- `full_name`, `address`, `city` are required; spaces are trimmed, so a value of only spaces is rejected.
- `phone`: optional, digits, spaces and `+ - ( )` only. `notes`: optional, at most 2000 characters. Blank = null.
- `help_reasons`: at least one of `company`, `shopping`, `prepared_food`, no duplicates.
- `schedule`: list of `{"day": "mon".."sun", "start": "HH:MM", "end": "HH:MM"}`, `start` before `end`,
  no overlapping slots on the same day (slots that only touch, like 10:00–12:00 and 12:00–14:00, are fine).
- `status`, `id`, `created_by`, `updated_by`, `created_at`, `updated_at` are set by the server.
  Sending them (or any unknown field) is a 422.

## Resetting the database (seed)

`app/seed.py` **drops all tables**, creates them again and inserts the demo accounts from `app/seed_data/users.csv`
and the synthetic pensioners from `app/seed_data/pensioners.csv` (made-up Bulgarian names, addresses and phone
numbers, never real people).

- **In Docker** it runs automatically on every start of the backend container, before the server.
  Every `docker compose up` starts from the same known data.
- **Locally** run it yourself whenever you want a fresh database (from `backend/`):
  ```
  uv run python -m app.seed
  ```
  `uvicorn --reload` never resets anything.

Both CSVs are read and validated **before** the database is touched. The reset itself runs in one transaction:
if it fails, the database stays as it was. If another connection is using the tables (e.g. an uncommitted
DBeaver transaction), it gives up after 5 s with a clear message.

### The seed CSVs (`app/seed_data/`)

One record per row. UTF-8 (Excel's "CSV UTF-8" works too), separator `;`, columns in any order.
A value containing `;` must be in double quotes. A bad row stops the seed with the file name, the row number
(as Excel shows it, the header is row 1) and the problem, e.g. `pensioners.csv, row 7: schedule.0: start must be before end`.

**`users.csv`**: `username;full_name;role;password`

| Column | Format |
|---|---|
| `username` | lower-case letters, digits, `.` `_` `-`, 3–50 characters, unique |
| `role` | `volunteer` / `staff` |
| `password` | demo password in plain text, at least 8 characters. Only its Argon2 hash goes into the database. |

**`pensioners.csv`**: `full_name;address;city;phone;help_reasons;schedule;notes;consent_given;status;days_ago;created_by`

```
Иван Петров Георгиев;ул. Шипка 12, ет. 3, ап. 7;София;02 000 0101;company|shopping;mon 10:00-12:00|thu 15:00-17:00;Живее сам.;true;new;45;volunteer1
```

| Column | Format |
|---|---|
| `help_reasons` | `company`, `shopping`, `prepared_food`, separated by `\|` |
| `schedule` | slots `day HH:MM-HH:MM` (days `mon`…`sun`), separated by `\|`. Empty = no schedule. |
| `phone`, `notes` | empty = none |
| `consent_given` | `true` / `false` |
| `status` | `new` / `exported`. Empty = `new`. |
| `days_ago` | how many days before the seed run the record was "created", so the data always looks recent |
| `created_by` | a username from `users.csv` (also used as `updated_by`) |

The pensioner data includes, on purpose:
- records of both volunteers (8 and 10) and of staff (2), so "own records only" is visible;
- records in every status, with and without consent, with and without a schedule;
- two likely duplicates for the duplicates report, each entered by the *other* volunteer (who can't see the
  original): rows 2 and 15 (same name and city, written differently), rows 3 and 16 (same phone number).

## Looking at the database

The backend also creates missing tables when it starts (existing data is kept), so it works on an empty database.

```
docker compose exec db psql -U pomogni -d pomogni -c "select * from pensioners;"
```

Or connect a GUI (e.g. DBeaver) to `127.0.0.1:5432`, database/user/password `pomogni`.

If a table's structure changed in the code, run the seed: it recreates all tables from the current code.

## Configuration

Settings come from environment variables. Each one has a development default, so no `.env` file is needed.

| Variable | Default | Notes |
|---|---|---|
| `DATABASE_URL` | `postgresql+psycopg://pomogni:pomogni@127.0.0.1:5432/pomogni` | In Docker Compose it points to the `db` service instead. Use `127.0.0.1`, not `localhost`: on Windows `localhost` tries IPv6 first and each connection hangs for seconds. |
| `JWT_SECRET` | a fixed development value | Signs the login tokens. **Development only**: anyone who knows it can forge tokens. A real deployment must set a long random value. |

## Dependencies

Managed with uv. Add a package with `uv add <package>`: it updates `pyproject.toml` and `uv.lock`.
Commit both files. The Docker build uses `uv sync --locked`, which fails if `uv.lock` is out of date.

## Project layout

```
backend/
├── app/
│   ├── main.py        FastAPI app: creates tables at startup, error handlers, routers under /api
│   ├── config.py      settings from environment variables
│   ├── db.py          engine, session factory, Base, get_db dependency
│   ├── dependencies.py  get_current_user (login required) and other shared dependencies
│   ├── security.py    password hashing (Argon2) and login tokens (JWT)
│   ├── enums.py       fixed value sets (help reasons, weekdays, status, user role)
│   ├── seed.py        reset the database + insert synthetic data (python -m app.seed)
│   ├── seed_data/     users.csv, pensioners.csv
│   ├── routers/       HTTP layer: routes, status codes          (Router)
│   ├── schemas/       Pydantic: what the API accepts/returns    (validation, trust boundary)
│   ├── services/      business rules                            (Service)
│   ├── repositories/  SQLAlchemy queries only                   (Repository)
│   └── models/        SQLAlchemy tables                         (Model)
├── tests/
│   ├── conftest.py    points the app at the test database (pomogni_test)
│   ├── unit/          unit tests (fake repositories in fakes.py)
│   └── api/           API integration tests (TestClient + test database)
├── Dockerfile
├── pyproject.toml     dependencies (+ pytest and coverage settings)
└── uv.lock            exact versions of all packages (committed)
```

## Tests

pytest, 181 tests, about 99% of the app code covered.

**Run them**
- Locally (from `backend/`, with the database running: `docker compose up -d db`):
  ```
  uv run pytest
  uv run pytest --cov --cov-report=term-missing     # with a coverage report
  uv run pytest tests/unit                          # unit tests only: no database needed
  ```
- In Docker (with the stack running, `docker compose up`):
  ```
  docker compose exec backend pytest
  ```

**Test database.** The tests never touch the demo data. They use a separate database on the same PostgreSQL
server, `<app database>_test` (`pomogni_test`), which `tests/conftest.py` sets up before the app connects and which
is created automatically if it doesn't exist. The API tests empty all its tables before every test, so each test
starts from an empty database and every request commits for real, as in production.

**Two kinds of tests**

| Folder | Kind | What runs | Covers |
|---|---|---|---|
| `tests/unit/` | unit tests (120) | one function or class; services get a **fake repository** (`tests/unit/fakes.py`), no database, no HTTP | validation rules (schemas), password hashing and tokens, the business rules of every service (permissions, consent, export), the export file builder, the seed CSV loader |
| `tests/api/` | API integration tests (61) | FastAPI's `TestClient` sends HTTP requests into the app in the same process: routing, login, validation, service, repository and real SQL on the test database | every endpoint and status code, the SQL filters (Cyrillic search, array filter), roles (404/403), the export files and marking, the database reset and its lock timeout |

There are no end-to-end (browser) tests in the backend: the clean-machine checklist in `run-and-verify.md` is the
manual end-to-end acceptance test.

**The tests do fail when a rule breaks.** Checked by breaking three rules on purpose (volunteers seeing every record,
volunteers deleting, no CSV formula guard): each one made both the unit and the API tests fail.
