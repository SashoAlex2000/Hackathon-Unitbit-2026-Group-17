# Backend: Pomogni Dnes API

FastAPI + SQLAlchemy 2 (synchronous) + PostgreSQL. Python 3.12, packages managed with [uv](https://docs.astral.sh/uv/).

- API docs (OpenAPI): http://localhost:8000/docs
- Health check: http://localhost:8000/api/health returns `{"status": "ok"}` when the API can reach the database (503 otherwise).

## Run everything in Docker

From the **repository root**:

```
docker compose up --build
```

This builds the backend image, starts PostgreSQL, waits until it is ready, then starts the backend.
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
│   ├── main.py        FastAPI app, includes the routers under /api
│   ├── config.py      settings from environment variables
│   ├── db.py          engine, session factory, Base, get_db dependency
│   └── routers/       HTTP layer (one module per resource)
├── Dockerfile
├── pyproject.toml     dependencies
└── uv.lock            exact versions of all packages (committed)
```

## Tests

Planned for a later step.
