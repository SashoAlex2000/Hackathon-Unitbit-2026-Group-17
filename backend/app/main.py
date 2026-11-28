from fastapi import FastAPI

from app.routers import health

app = FastAPI(
    title="Pomogni Dnes API",
    description="Data entry and export of pensioners who need help. Prototype with synthetic data only.",
    version="0.1.0",
)

# Every route lives under /api (the frontend's dev server forwards /api to this backend).
app.include_router(health.router, prefix="/api")
