from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse

from app import models  # noqa: F401  (registers the tables in Base.metadata)
from app.db import Base, engine
from app.routers import auth, export, health, pensioners
from app.services.errors import AuthenticationError, NotFoundError, PermissionDeniedError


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
    description=(
        "Data entry and export of pensioners who need help. Prototype with synthetic data only.\n\n"
        "Click **Authorize** and log in with a demo account (see the backend README) to try the protected routes."
    ),
    version="0.1.0",
    lifespan=lifespan,
)


@app.exception_handler(NotFoundError)
async def not_found_handler(_request: Request, exc: NotFoundError) -> JSONResponse:
    return JSONResponse(status_code=status.HTTP_404_NOT_FOUND, content={"detail": str(exc)})


@app.exception_handler(PermissionDeniedError)
async def permission_denied_handler(_request: Request, exc: PermissionDeniedError) -> JSONResponse:
    return JSONResponse(status_code=status.HTTP_403_FORBIDDEN, content={"detail": str(exc)})


@app.exception_handler(AuthenticationError)
async def authentication_error_handler(_request: Request, exc: AuthenticationError) -> JSONResponse:
    # WWW-Authenticate: Bearer is what the HTTP standard expects with a 401.
    return JSONResponse(
        status_code=status.HTTP_401_UNAUTHORIZED,
        content={"detail": str(exc)},
        headers={"WWW-Authenticate": "Bearer"},
    )


# Every route lives under /api (the frontend's dev server forwards /api to this backend).
app.include_router(health.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(pensioners.router, prefix="/api")
app.include_router(export.router, prefix="/api")
