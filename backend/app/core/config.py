from pathlib import Path
from typing import List
from dotenv import load_dotenv
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Codexa API"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = False

    DATABASE_URL: str = f"sqlite:///{(BACKEND_DIR / 'codexa.db').as_posix()}"

    JWT_SECRET_KEY: str = "dev-only-insecure-secret-change-in-production-32chars"
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 120

    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173"

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"

    UPLOAD_DIR: str = "uploads"
    MAX_PDF_SIZE_MB: int = 20
    MAX_RECORDING_SIZE_MB: int = 50

    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_AUTH_PER_MINUTE: int = 20
    RATE_LIMIT_AI_PER_MINUTE: int = 30

    SEED_DEMO_DATA: bool = True

    @field_validator("ENVIRONMENT")
    @classmethod
    def validate_environment(cls, value: str) -> str:
        allowed = {"development", "staging", "production", "test"}
        normalized = value.strip().lower()
        if normalized not in allowed:
            raise ValueError(f"ENVIRONMENT must be one of {sorted(allowed)}")
        return normalized

    @property
    def normalized_database_url(self) -> str:
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://") :]
        if url.startswith("postgresql://") and "+psycopg" not in url:
            return "postgresql+psycopg://" + url[len("postgresql://") :]
        return url

    @property
    def cors_origins_list(self) -> List[str]:
        origins = [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]
        if self.ENVIRONMENT == "production":
            if not origins or "*" in origins:
                raise ValueError("Production CORS_ORIGINS must explicitly list allowed domains (no '*').")
        return origins

    @property
    def upload_root(self) -> Path:
        raw = Path(self.UPLOAD_DIR)
        path = raw if raw.is_absolute() else (BACKEND_DIR / raw)
        path.mkdir(parents=True, exist_ok=True)
        return path

    def validate_runtime(self) -> None:
        _ = self.cors_origins_list
        if self.ENVIRONMENT == "production":
            if len(self.JWT_SECRET_KEY) < 32 or "change" in self.JWT_SECRET_KEY.lower() or "dev-only" in self.JWT_SECRET_KEY.lower():
                raise ValueError("JWT_SECRET_KEY must be a strong 32+ character secret in production.")
            if self.normalized_database_url.startswith("sqlite"):
                raise ValueError("SQLite is not permitted in production multi-user deployments; configure PostgreSQL DATABASE_URL.")


settings = Settings()
