from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse

from app import models  # noqa: F401  (registers the tables in Base.metadata)
from app.db import Base, engine
from app.routers import health, pensioners
from app.services.errors import NotFoundError


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    # Runs once when the server starts (and after every --reload).
    # create_all only creates MISSING tables: it never drops or changes existing ones,
    # so no data is lost on reload. The full reset + seed is a separate command (app/seed.py),
    # run before the server in Docker. This is just a safety net for an empty local database.
    Base.metadata.create_all(engine)
    yield


app = FastAPI(
    title="Pomogni Dnes API",
    description="Data entry and export of pensioners who need help. Prototype with synthetic data only.",
    version="0.1.0",
    lifespan=lifespan,
)


@app.exception_handler(NotFoundError)
async def not_found_handler(_request: Request, exc: NotFoundError) -> JSONResponse:
    return JSONResponse(status_code=status.HTTP_404_NOT_FOUND, content={"detail": str(exc)})


# Every route lives under /api (the frontend's dev server forwards /api to this backend).
app.include_router(health.router, prefix="/api")
app.include_router(pensioners.router, prefix="/api")
