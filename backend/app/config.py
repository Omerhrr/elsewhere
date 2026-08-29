"""Elsewhere backend configuration.

SQLite by default (zero-setup prototype); set DATABASE_URL to move to
Postgres in staging/production. Alembic migrations apply to both.
"""
import os


class Settings:
    APP_NAME: str = "Elsewhere API"
    ENV: str = os.environ.get("ELSEWHERE_ENV", "prototype")

    DATABASE_URL: str = os.environ.get(
        "ELSEWHERE_DATABASE_URL",
        f"sqlite:///{os.path.join(os.path.dirname(os.path.dirname(__file__)), 'data', 'elsewhere.db')}",
    )

    JWT_SECRET: str = os.environ.get("ELSEWHERE_JWT_SECRET", "elsewhere-prototype-secret")
    JWT_ALGORITHM: str = "HS256"
    TOKEN_TTL_SECONDS: int = 60 * 60 * 24 * 7

    # FX quote lifetime (Master Plan §11.1)
    QUOTE_TTL_SECONDS: int = 60

    # LP prototype time-compression for earnings accrual
    LP_ACCRUAL_SCALE: float = 12000.0

    CORS_ORIGINS: list[str] = ["*"]


settings = Settings()
