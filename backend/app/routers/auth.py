import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rate_limit import limit_requests
from app.core.security import create_access_token, get_current_user, hash_password, verify_password
from app.database import get_db
from app.models.user import Batch, User
from app.routers.mappers import record_audit_log, user_to_out
from app.schemas.auth import LoginRequest, RegisterRequest, StudentProfileUpdate, TokenResponse, UserOut

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> TokenResponse:
    limit_requests("auth_login", settings.RATE_LIMIT_AUTH_PER_MINUTE)(request)
    ident = payload.identifier.strip()
    user = (
        db.query(User)
        .filter(
            (func.lower(User.email) == ident.lower()) | (func.lower(User.roll_number) == ident.lower())
        )
        .first()
    )
    if not user or not user.is_active or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/roll number or password.",
        )

    token = create_access_token(user_id=user.id, role=user.role)
    record_audit_log(db, user, "login", user.email, f"Authenticated via {user.role} portal")
    db.commit()
    return TokenResponse(access_token=token, user=UserOut(**user_to_out(user)))


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_student(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Public self-registration strictly creates Student accounts; never escalates to admin."""
    limit_requests("auth_register", settings.RATE_LIMIT_AUTH_PER_MINUTE)(request)
    normalized_email = payload.email.strip().lower()
    existing = db.query(User).filter(func.lower(User.email) == normalized_email).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")

    if payload.rollNumber:
        roll_taken = (
            db.query(User).filter(func.lower(User.roll_number) == payload.rollNumber.strip().lower()).first()
        )
        if roll_taken:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Roll number is already registered.")

    batch = db.query(Batch).filter(Batch.name == payload.batch).first()
    user = User(
        id=f"std-{uuid.uuid4().hex[:8]}",
        name=payload.name.strip(),
        email=normalized_email,
        roll_number=payload.rollNumber.strip() if payload.rollNumber else f"CS-{uuid.uuid4().hex[:6].upper()}",
        hashed_password=hash_password(payload.password),
        role="student",
        department=payload.department.strip(),
        batch_id=batch.id if batch else None,
        batch_name=payload.batch.strip(),
        readiness_status="On Track",
        last_activity="Just joined",
    )
    db.add(user)
    if batch:
        batch.total_students += 1
    db.flush()
    record_audit_log(db, user, "student_registered", user.email, f"Registered in {user.batch_name}")
    db.commit()
    db.refresh(user)

    token = create_access_token(user_id=user.id, role=user.role)
    return TokenResponse(access_token=token, user=UserOut(**user_to_out(user)))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)) -> UserOut:
    return UserOut(**user_to_out(current_user))


@router.patch("/me", response_model=UserOut)
def update_my_profile(
    payload: StudentProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UserOut:
    if payload.name is not None:
        current_user.name = payload.name.strip()
    if payload.department is not None:
        current_user.department = payload.department.strip()
    if payload.batch is not None and current_user.role == "student":
        batch = db.query(Batch).filter(Batch.name == payload.batch.strip()).first()
        current_user.batch_name = payload.batch.strip()
        current_user.batch_id = batch.id if batch else current_user.batch_id
    db.commit()
    db.refresh(current_user)
    return UserOut(**user_to_out(current_user))
