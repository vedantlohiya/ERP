from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Batch(Base):
    __tablename__ = "batches"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False)
    total_students: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    completed_assessments: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    average_readiness: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    needs_practice_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    students: Mapped[list["User"]] = relationship(back_populates="batch_rel")


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    roll_number: Mapped[Optional[str]] = mapped_column(String(64), unique=True, index=True, nullable=True)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(24), index=True, nullable=False, default="student")
    department: Mapped[str] = mapped_column(String(120), nullable=False, default="Computer Science")
    batch_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("batches.id", ondelete="SET NULL"), index=True, nullable=True
    )
    batch_name: Mapped[str] = mapped_column(String(64), index=True, nullable=False, default="2026 CS-A")
    completed_sessions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    code_understanding_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    speaking_delivery_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    readiness_status: Mapped[str] = mapped_column(String(32), default="Marginal", nullable=False)
    last_activity: Mapped[str] = mapped_column(String(64), default="Active", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    batch_rel: Mapped[Optional["Batch"]] = relationship(back_populates="students")
