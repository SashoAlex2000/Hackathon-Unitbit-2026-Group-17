# Pomogni Dnes (Help Today): data entry app

A small web app for the NGO **"Pomogni Dnes"**. Its volunteers and staff record **pensioners who need help** (company, shopping, prepared food), together with when each person is available for visits. Staff export the records as files that are passed on to partner NGOs.

This is a **hackathon prototype** (UNIBIT Hackathon 2026). **All data is synthetic:** every name, address and phone number is made up.

| Part | Technology |
|---|---|
| Frontend | React (JavaScript), Vite, MUI |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, JWT login |
| Database | PostgreSQL 17 |
| Running it | Docker Compose: three containers (`db`, `backend`, `frontend`) |

There are two ways to run the app:

- **[Docker workflow](#3-run-the-app-with-docker):** everything runs in Docker. Use this to **try out or check** the app.
- **[Development workflow](#4-run-the-app-in-development-mode):** only the database runs in Docker. The backend and frontend run directly on your machine and reload when you save a file. Use this to **change the code**.

---

## 1. Prerequisites

Which tools you need depends on the workflow:

| Tool | Docker workflow | Development workflow | Check with |
|---|---|---|---|
| **Git** | ✓ | ✓ | `git --version` |
| **Docker** with Compose v2 | ✓ | ✓ (for the database) | `docker --version` and `docker compose version` |
| **uv** (Python package manager) | – | ✓ | `uv --version` |
| **Python 3.12** | – | ✓ (uv can install it for you) | `uv run python --version` (from `backend/`) |
| **Node.js 22** (includes npm) | – | ✓ | `node --version` (should print `v22.x`) |

> **Compose v2 is required:** the command is `docker compose`, with a space. The old standalone `docker-compose` (v1) is not supported.

### Windows

1. **Git:** `winget install Git.Git`, or download it from https://git-scm.com/download/win.
2. **Docker Desktop:** `winget install Docker.DockerDesktop`, or download it from https://docs.docker.com/desktop/setup/install/windows-install/.
   - Docker Desktop runs on **WSL 2**. If the installer asks for it, open **PowerShell as administrator**, run `wsl --install`, then restart the computer.
   - **Start Docker Desktop before running any `docker` command,** and wait until it shows that the engine is running. Otherwise you get an error like `error during connect`.
   - Optional: *Settings → General → Start Docker Desktop when you sign in to your computer*.
3. **uv** (development workflow only): `winget install astral-sh.uv`, or in PowerShell:
   ```
   powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
   ```
4. **Python 3.12** (development workflow only): uv can install it:
   ```
   uv python install 3.12
   ```
   If you skip this, `uv sync` downloads Python 3.12 automatically the first time.
5. **Node.js 22** (development workflow only): `winget install OpenJS.NodeJS.22`, or download it from https://nodejs.org/en/download.

Open a **new** terminal after installing, so the new commands are found.

### Linux

1. **Git:** `sudo apt install git` (Debian/Ubuntu) or `sudo dnf install git` (Fedora).
2. **Docker Engine + Compose plugin:** follow the guide for your distribution at https://docs.docker.com/engine/install/. Make sure the `docker-compose-plugin` package is installed.
   - Start Docker and enable it at boot:
     ```
     sudo systemctl enable --now docker
     ```
   - To run `docker` without `sudo`, add your user to the `docker` group, then **log out and back in**:
     ```
     sudo usermod -aG docker $USER
     ```
     Otherwise, put `sudo` in front of every `docker` command in this README.
3. **uv** (development workflow only):
   ```
   curl -LsSf https://astral.sh/uv/install.sh | sh
   ```
4. **Python 3.12** (development workflow only): `uv python install 3.12`. Or skip it, and `uv sync` downloads Python 3.12 the first time.
5. **Node.js 22** (development workflow only): use the instructions for your distribution at https://nodejs.org/en/download, for example through `nvm` (`nvm install 22`).

### Free ports

The app uses these ports on your machine. All of them are bound to `127.0.0.1`, so other computers can't reach them.

| Port | Used by |
|---|---|
| `5173` | the web UI (frontend) |
| `8000` | the API (backend) |
| `5432` | PostgreSQL |

If a port is already in use, for example by a locally installed PostgreSQL on `5432`, stop that program first.

---

## 2. Get the code

The code is on GitHub: https://github.com/SashoAlex2000/Hackathon-Unitbit-2026-Group-17

```
git clone https://github.com/SashoAlex2000/Hackathon-Unitbit-2026-Group-17.git
cd Hackathon-Unitbit-2026-Group-17
```

All commands below start from this **repository root**, unless they say otherwise.

---

## 3. Run the app with Docker

**You need:** Git and Docker, with Docker running.

```
docker compose up --build
```

The first start takes a few minutes, because Docker downloads the base images and installs the packages. Later starts are much faster.

**What happens:**
1. **`db`:** PostgreSQL starts. Compose waits until it accepts connections.
2. **`backend`:** it **resets the database** (drops all tables, creates them again and inserts the synthetic demo data), then starts the API. The log shows `Database reset: ...`, then `Uvicorn running on http://0.0.0.0:8000`.
3. **`frontend`:** the web UI starts. The log shows `VITE ... ready`.

**Then open:**
- **App:** http://localhost:5173
- **API documentation:** http://localhost:8000/docs (log in with the **Authorize** button)

**Demo accounts** (synthetic, password **`demo1234`** for all):

| Username | Role | Can do |
|---|---|---|
| `staff` | staff | See all records (20), add, edit, **delete** and **export** |
| `volunteer1` | volunteer | Add records, and see and edit **only their own** (8) |
| `volunteer2` | volunteer | Add records, and see and edit **only their own** (10) |

**Stop:** `Ctrl+C`, then:
```
docker compose down
```

**Good to know:**
- **Every start begins from the same demo data.** The database is reset each time the backend container starts, so anything entered in the app is gone after a restart. This is intended for a prototype.
- **Code changes need a rebuild.** After pulling new code, start with `--build` again.
- **Run in the background:** `docker compose up --build -d`, then follow the logs with `docker compose logs -f`.
- **If the backend container stops right away,** read why with `docker compose logs backend`. A seed error names the file, row and problem.

---

## 4. Run the app in development mode

**You need:** Git, Docker, uv (with Python 3.12) and Node.js 22.

In this mode **only the database runs in Docker**. The backend and frontend run on your machine and reload automatically when you save a file. Use **three terminals**.

> If the Docker workflow is running, stop it first with `docker compose down`. Ports `8000` and `5173` can be used by only one program at a time.

### Terminal 1: the database

From the repository root:
```
docker compose up -d db
```
`-d` runs it in the background. Stop it later with `docker compose stop db`.

### Terminal 2: the backend

```
cd backend
uv sync                          # first time, and after the dependencies change
uv run python -m app.seed        # fill the database with the demo data
uv run uvicorn app.main:app --reload
```

The API runs at http://localhost:8000, with docs at http://localhost:8000/docs.

**Seeding works differently from the Docker workflow:**
- Here **nothing is reset automatically.** Run `uv run python -m app.seed` whenever you want fresh demo data. It **drops all tables** and inserts the data from `backend/app/seed_data/*.csv` again.
- **Saving a file (`--reload`) never deletes data.**
- **If you skip the seed on a new database,** the tables exist but are empty, so there are no users and **you can't log in.**
- `docker compose down` removes the database container. After the next `docker compose up -d db`, run the seed again.

### Terminal 3: the frontend

```
cd frontend
npm install                      # first time, and after package.json changes
npm run dev
```

Open http://localhost:5173 and log in with the [demo accounts](#3-run-the-app-with-docker). Requests to `/api` are forwarded to the backend at http://localhost:8000.

**Frontend without the backend (mock mode):**
```
npm run dev:mock
```
The app uses built-in fake data instead of the backend. You don't need the database or the backend for this. The mock users are the same usernames, with the password **`demo`**. Reloading the page resets the data.

---

## 5. Run the tests

The backend tests use a **separate database** (`pomogni_test`) that is created automatically, so they never touch the demo data.

### In Docker

Start the app first (`docker compose up --build`). Then, in a **second terminal**, from the repository root:

```
docker compose exec backend pytest
docker compose exec frontend npm test
```

You need nothing installed besides Docker.

### In development mode

**Backend.** The database must be running (`docker compose up -d db`):
```
cd backend
uv run pytest                                      # all tests
uv run pytest tests/unit                           # unit tests only (no database needed)
uv run pytest --cov --cov-report=term-missing      # with a coverage report
```

**Frontend.** No backend or database needed:
```
cd frontend
npm test                 # run all tests once
npm run test:watch       # re-run the tests when files change
```

---

## 6. Troubleshooting

| Problem | Cause and fix |
|---|---|
| `error during connect` / `Cannot connect to the Docker daemon` | Docker isn't running. **Windows:** start Docker Desktop and wait for it to show it's running. **Linux:** `sudo systemctl start docker`. |
| `permission denied ... docker.sock` (Linux) | Your user isn't in the `docker` group. See [Linux prerequisites](#linux), or use `sudo`. |
| `port is already allocated` / `address already in use` | Another program uses port `5173`, `8000` or `5432` (often a local PostgreSQL), or the other workflow is still running. Stop it, or run `docker compose down`. |
| `docker-compose: command not found`, or the `name` key is rejected | You have Compose v1. Install Docker with Compose v2 and use `docker compose` (with a space). |
| The backend container exits right after starting | Run `docker compose logs backend`. The seed prints which CSV row is wrong, or that the database wasn't reachable. |
| The seed fails with a message about another connection | A database tool (e.g. DBeaver) has an open transaction. Commit or close it and run the seed again. |
| You can't log in (development workflow) | The database has no data yet. Run `uv run python -m app.seed` in `backend/`. |
| The frontend shows errors for every request (development workflow) | The backend isn't running on port `8000`. Start it in terminal 2. |

---

## 7. Project layout

```
.
├── docker-compose.yml   the three containers: db, backend, frontend
├── backend/             FastAPI app, seed data, tests        → backend/README.md
└── frontend/            React app, mock mode, tests          → frontend/README.md
```

More details (API endpoints, roles and permissions, seed CSV format, configuration) are in **`backend/README.md`** and **`frontend/README.md`**.
