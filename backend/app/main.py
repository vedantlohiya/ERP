from contextlib import asynccontextmanager
import time
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.core.logging import configure_logging, logger
from app.database import Base, SessionLocal, engine
from app.routers import admin, auth, collaboration, health, interviews, knowledge, recordings, students
from app.services.seed import seed_initial_data

configure_logging()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.validate_runtime()
    settings.upload_root.mkdir(parents=True, exist_ok=True)
    if settings.ENVIRONMENT != "production":
        Base.metadata.create_all(bind=engine)
    if settings.SEED_DEMO_DATA:
        db = SessionLocal()
        try:
            seed_initial_data(db)
        finally:
            db.close()
    logger.info("Codexa backend started in %s mode", settings.ENVIRONMENT)
    yield
    logger.info("Codexa backend shutting down")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    docs_url="/docs" if settings.ENVIRONMENT != "production" else None,
    redoc_url="/redoc" if settings.ENVIRONMENT != "production" else None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)


@app.middleware("http")
async def request_timing_middleware(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - start) * 1000, 1)
    logger.info(
        "%s %s -> %s (%sms)",
        request.method,
        request.url.path,
        response.status_code,
        elapsed_ms,
    )
    return response


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": True, "detail": exc.detail},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    sanitized_errors = [
        {"loc": err.get("loc"), "msg": err.get("msg"), "type": err.get("type")}
        for err in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={"error": True, "detail": "Validation failed", "fields": sanitized_errors},
    )


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_exception_handler(_request: Request, exc: SQLAlchemyError) -> JSONResponse:
    logger.error("Database error (%s)", type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={"error": True, "detail": "A database processing error occurred."},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    logger.error("Unhandled exception (%s)", type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={"error": True, "detail": "An internal server error occurred."},
    )


app.include_router(health.router)
app.include_router(auth.router)
app.include_router(students.router)
app.include_router(admin.router)
app.include_router(knowledge.router)
app.include_router(interviews.router)
app.include_router(recordings.router)
app.include_router(collaboration.router)
