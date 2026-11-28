"""App settings, read from environment variables.

Every setting has a development default, so the app starts without a .env file.
Environment variable names are case-insensitive: DATABASE_URL sets `database_url`.
"""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Default: the `db` container, reached from the developer's machine through 127.0.0.1:5432.
    # Inside Docker Compose, DATABASE_URL is overridden to use the host name `db`.
    # 127.0.0.1, not `localhost`: on Windows `localhost` tries IPv6 (::1) first, which hangs
    # (measured: 5 s per connection vs 0.02 s), because Docker publishes the port on IPv4 only.
    database_url: str = "postgresql+psycopg://pomogni:pomogni@127.0.0.1:5432/pomogni"

    # Signs the login tokens (JWT). This default is for DEVELOPMENT ONLY: anyone who knows it
    # can forge tokens. A real deployment must set JWT_SECRET to a long random value.
    jwt_secret: str = "dev-only-insecure-jwt-secret-do-not-use-in-production"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 8 * 60  # 8 hours, no refresh tokens


settings = Settings()
