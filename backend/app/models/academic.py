from datetime import datetime, timezone
from typing import Any, Optional
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class PdfDocument(Base):
    __tablename__ = "pdf_documents"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    subject: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    file_size: Mapped[str] = mapped_column(String(32), default="1.0 MB", nullable=False)
    page_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="Ready", nullable=False)
    extracted_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    key_topics: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    target_type: Mapped[str] = mapped_column(String(24), default="batch", nullable=False)
    assigned_batches: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    assigned_class: Mapped[str] = mapped_column(String(120), default="Computer Science", nullable=False)
    assigned_student_ids: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    created_by: Mapped[str] = mapped_column(String(120), default="Dr. Marcus Vance", nullable=False)
    owner_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    uploaded_at: Mapped[str] = mapped_column(String(64), default="Today", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    questions: Mapped[list["PdfQuestion"]] = relationship(
        back_populates="document", cascade="all, delete-orphan", order_by="PdfQuestion.question_number"
    )


class PdfQuestion(Base):
    __tablename__ = "pdf_questions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    pdf_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("pdf_documents.id", ondelete="CASCADE"), index=True, nullable=False
    )
    question_number: Mapped[int] = mapped_column(Integer, nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    topic: Mapped[str] = mapped_column(String(255), nullable=False)
    difficulty: Mapped[str] = mapped_column(String(24), default="Medium", nullable=False)
    context_snippet: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    document: Mapped["PdfDocument"] = relationship(back_populates="questions")


class InterviewSession(Base):
    __tablename__ = "interview_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    student_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    pdf_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("pdf_documents.id", ondelete="SET NULL"), index=True, nullable=True
    )
    pdf_title: Mapped[str] = mapped_column(String(255), nullable=False)
    pdf_subject: Mapped[str] = mapped_column(String(120), nullable=False, default="Computer Science")
    track: Mapped[str] = mapped_column(String(24), nullable=False, default="technical")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="completed")
    questions: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    coaching_report: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    overall_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    technical_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    delivery_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    started_at: Mapped[str] = mapped_column(String(64), nullable=False, default="Today")
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Assessment(Base):
    __tablename__ = "assessments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    student_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    session_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("interview_sessions.id", ondelete="SET NULL"), nullable=True
    )
    student_name: Mapped[str] = mapped_column(String(120), nullable=False)
    roll_number: Mapped[str] = mapped_column(String(64), nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False)
    batch_name: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    project_title: Mapped[str] = mapped_column(String(255), nullable=False)
    assessment_type: Mapped[str] = mapped_column(String(64), nullable=False)
    completion_date: Mapped[str] = mapped_column(String(64), nullable=False)
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    code_understanding: Mapped[int] = mapped_column(Integer, nullable=False)
    speaking_delivery: Mapped[int] = mapped_column(Integer, nullable=False)
    review_status: Mapped[str] = mapped_column(String(32), index=True, default="Pending Review", nullable=False)
    faculty_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    question_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    student_response_snippet: Mapped[str] = mapped_column(Text, nullable=False, default="")
    ai_evaluation_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class ExamPaper(Base):
    __tablename__ = "exam_papers"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    subject: Mapped[str] = mapped_column(String(120), nullable=False)
    batch_name: Mapped[str] = mapped_column(String(64), nullable=False)
    assigned_batches: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    assigned_student_ids: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    total_marks: Mapped[int] = mapped_column(Integer, nullable=False, default=50)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    exam_date: Mapped[str] = mapped_column(String(64), nullable=False)
    start_time: Mapped[str] = mapped_column(String(32), nullable=False)
    end_time: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(24), index=True, nullable=False, default="published")
    questions: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    created_date: Mapped[str] = mapped_column(String(64), nullable=False)
    created_by: Mapped[str] = mapped_column(String(120), nullable=False, default="Dr. Marcus Vance")
    results_released: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    instructions: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)


class ExamSubmission(Base):
    __tablename__ = "exam_submissions"
    __table_args__ = (UniqueConstraint("paper_id", "student_id", name="uq_paper_student_submission"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    paper_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("exam_papers.id", ondelete="CASCADE"), index=True, nullable=False
    )
    student_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    student_name: Mapped[str] = mapped_column(String(120), nullable=False)
    roll_number: Mapped[str] = mapped_column(String(64), nullable=False)
    batch_name: Mapped[str] = mapped_column(String(64), nullable=False)
    submitted_at: Mapped[str] = mapped_column(String(64), nullable=False)
    time_spent_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    auto_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    manual_marks_override: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    final_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_marks: Mapped[int] = mapped_column(Integer, default=50, nullable=False)
    status: Mapped[str] = mapped_column(String(24), index=True, default="submitted", nullable=False)
    proctor_alerts: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    answers: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    faculty_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    evaluated_by: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    evaluation_date: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)


class Recording(Base):
    __tablename__ = "recordings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    session_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("interview_sessions.id", ondelete="SET NULL"), index=True, nullable=True
    )
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_filename: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    content_type: Mapped[str] = mapped_column(String(64), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    question_markers: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class FeedbackComment(Base):
    __tablename__ = "feedback_comments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    student_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    author_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    author_name: Mapped[str] = mapped_column(String(120), nullable=False)
    author_role: Mapped[str] = mapped_column(String(24), nullable=False)
    assessment_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("assessments.id", ondelete="SET NULL"), index=True, nullable=True
    )
    subject_title: Mapped[str] = mapped_column(String(255), nullable=False)
    comment_text: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(32), default="academic", nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    link_page: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    actor_user_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    actor_role: Mapped[str] = mapped_column(String(24), nullable=False)
    actor_name: Mapped[str] = mapped_column(String(120), nullable=False)
    action: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    target: Mapped[str] = mapped_column(String(255), nullable=False)
    details: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
