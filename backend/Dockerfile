# Backend image: Python 3.12 + the packages pinned in uv.lock + the app code.
FROM python:3.12-slim

# uv itself, copied from its official image. Same version as on the dev machine.
COPY --from=ghcr.io/astral-sh/uv:0.10.6 /uv /uvx /bin/

WORKDIR /app

# UV_COMPILE_BYTECODE: precompile .pyc files, so the container starts faster.
# UV_LINK_MODE=copy:   avoids a warning, because the uv cache and /app are on different filesystems.
# UV_PYTHON_DOWNLOADS: use the image's Python 3.12, never download another one.
# PYTHONUNBUFFERED:    print logs immediately, so `docker compose logs` shows them.
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    PYTHONUNBUFFERED=1

# 1) Dependencies first. Docker caches this layer, so it only re-runs when
#    pyproject.toml or uv.lock change, not on every code change.
#    --locked: fail if uv.lock is out of date with pyproject.toml.
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --locked

# 2) Then the app code.
COPY . .

# Put the environment's executables (uvicorn, later pytest) on PATH,
# so `docker compose exec backend <command>` works without `uv run`.
ENV PATH="/app/.venv/bin:$PATH"

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
