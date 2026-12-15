from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database import get_db

router = APIRouter(tags=["health"])


def _check_database(db: Session) -> str:
    try:
        db.execute(text("SELECT 1"))
        return "connected"
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database health check failed.",
        )


@router.get("/health")
def root_health(db: Session = Depends(get_db)) -> dict:
    db_status = _check_database(db)
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "database": db_status,
    }


@router.get("/api/v1/health")
def api_v1_health(db: Session = Depends(get_db)) -> dict:
    db_status = _check_database(db)
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "apiVersion": "v1",
        "environment": settings.ENVIRONMENT,
        "database": db_status,
        "geminiConfigured": bool(settings.GEMINI_API_KEY),
    }
