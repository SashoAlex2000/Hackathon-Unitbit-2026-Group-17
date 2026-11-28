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

## API

All routes are under `/api`. The full, always up-to-date description is at http://localhost:8000/docs.

| Method | Path | Result |
|---|---|---|
| GET | `/api/health` | 200 `{"status": "ok"}`, or 503 if the database is unreachable |
| GET | `/api/pensioners?city=&help_reason=&status=&q=` | 200, list (newest first). All filters optional. |
| GET | `/api/pensioners/{id}` | 200, or 404 |
| POST | `/api/pensioners` | 201 with the created record, or 422 |
| PUT | `/api/pensioners/{id}` | 200 (full replacement), 404 or 422 |
| DELETE | `/api/pensioners/{id}` | 204, or 404 |

Validation rules (all enforced by the backend, whatever the frontend does):
- `full_name`, `address`, `city` are required; spaces are trimmed, so a value of only spaces is rejected.
- `phone`: optional, digits, spaces and `+ - ( )` only. `notes`: optional, at most 2000 characters. Blank = null.
- `help_reasons`: at least one of `company`, `shopping`, `prepared_food`, no duplicates.
- `schedule`: list of `{"day": "mon".."sun", "start": "HH:MM", "end": "HH:MM"}`, `start` before `end`,
  no overlapping slots on the same day (slots that only touch, like 10:00–12:00 and 12:00–14:00, are fine).
- `status`, `id`, `created_at`, `updated_at` are set by the server. Sending them (or any unknown field) is a 422.

## Resetting the database (seed)

`app/seed.py` **drops all tables**, creates them again and inserts the synthetic pensioners from
`app/seed_data/pensioners.csv` (made-up Bulgarian names, addresses and phone numbers, never real people).

- **In Docker** it runs automatically on every start of the backend container, before the server.
  Every `docker compose up` starts from the same known data.
- **Locally** run it yourself whenever you want a fresh database (from `backend/`):
  ```
  uv run python -m app.seed
  ```
  `uvicorn --reload` never resets anything.

The whole CSV is read and validated (with the same rules as the API) **before** the database is touched.
The reset itself runs in one transaction: if it fails, the database stays as it was. If another connection is
using the tables (e.g. an uncommitted DBeaver transaction), it gives up after 5 s with a clear message.

### The seed CSV (`app/seed_data/pensioners.csv`)

One pensioner per row. UTF-8 (Excel's "CSV UTF-8" works too), separator `;`.

```
full_name;address;city;phone;help_reasons;schedule;notes;consent_given;status;days_ago
Иван Петров Георгиев;ул. Шипка 12, ет. 3, ап. 7;София;02 000 0101;company|shopping;mon 10:00-12:00|thu 15:00-17:00;Живее сам.;true;new;45
```

| Column | Format |
|---|---|
| `help_reasons` | `company`, `shopping`, `prepared_food`, separated by `\|` |
| `schedule` | slots `day HH:MM-HH:MM` (days `mon`…`sun`), separated by `\|`. Empty = no schedule. |
| `phone`, `notes` | empty = none |
| `consent_given` | `true` / `false` |
| `status` | `new` / `exported`. Empty = `new`. |
| `days_ago` | how many days before the seed run the record was "created", so the data always looks recent |

A value containing `;` must be in double quotes. A bad row stops the seed with the file name, the row number
(as Excel shows it, the header is row 1) and the problem, e.g. `pensioners.csv, row 7: schedule.0: start must be before end`.

The data includes, on purpose:
- records in every status, with and without consent, with and without a schedule;
- two likely duplicates for the duplicates report: rows 2 and 15 (same name and city, written differently),
  rows 3 and 16 (same phone number).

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
│   ├── enums.py       fixed value sets (help reasons, weekdays, status)
│   ├── seed.py        reset the database + insert synthetic data (python -m app.seed)
│   ├── routers/       HTTP layer: routes, status codes          (Router)
│   ├── schemas/       Pydantic: what the API accepts/returns    (validation, trust boundary)
│   ├── services/      business rules                            (Service)
│   ├── repositories/  SQLAlchemy queries only                   (Repository)
│   └── models/        SQLAlchemy tables                         (Model)
├── Dockerfile
├── pyproject.toml     dependencies
└── uv.lock            exact versions of all packages (committed)
```

## Tests

Planned for a later step.
