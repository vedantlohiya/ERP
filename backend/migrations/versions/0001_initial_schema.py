"""Initial Codexa relational schema.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-15
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "batches",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=64), nullable=False),
        sa.Column("department", sa.String(length=120), nullable=False),
        sa.Column("total_students", sa.Integer(), nullable=False),
        sa.Column("completed_assessments", sa.Integer(), nullable=False),
        sa.Column("average_readiness", sa.Integer(), nullable=False),
        sa.Column("needs_practice_count", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name"),
    )
    op.create_index("ix_batches_name", "batches", ["name"], unique=False)

    op.create_table(
        "users",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("roll_number", sa.String(length=64), nullable=True),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=24), nullable=False),
        sa.Column("department", sa.String(length=120), nullable=False),
        sa.Column("batch_id", sa.String(length=64), nullable=True),
        sa.Column("batch_name", sa.String(length=64), nullable=False),
        sa.Column("completed_sessions", sa.Integer(), nullable=False),
        sa.Column("code_understanding_score", sa.Integer(), nullable=False),
        sa.Column("speaking_delivery_score", sa.Integer(), nullable=False),
        sa.Column("readiness_status", sa.String(length=32), nullable=False),
        sa.Column("last_activity", sa.String(length=64), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["batch_id"], ["batches.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email"),
        sa.UniqueConstraint("roll_number"),
    )
    op.create_index("ix_users_batch_id", "users", ["batch_id"], unique=False)
    op.create_index("ix_users_batch_name", "users", ["batch_name"], unique=False)
    op.create_index("ix_users_email", "users", ["email"], unique=False)
    op.create_index("ix_users_role", "users", ["role"], unique=False)
    op.create_index("ix_users_roll_number", "users", ["roll_number"], unique=False)

    op.create_table(
        "pdf_documents",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("subject", sa.String(length=120), nullable=False),
        sa.Column("file_name", sa.String(length=255), nullable=False),
        sa.Column("stored_path", sa.String(length=512), nullable=True),
        sa.Column("file_size", sa.String(length=32), nullable=False),
        sa.Column("page_count", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("extracted_text", sa.Text(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("key_topics", sa.JSON(), nullable=False),
        sa.Column("target_type", sa.String(length=24), nullable=False),
        sa.Column("assigned_batches", sa.JSON(), nullable=False),
        sa.Column("assigned_class", sa.String(length=120), nullable=False),
        sa.Column("assigned_student_ids", sa.JSON(), nullable=False),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("owner_id", sa.String(length=64), nullable=True),
        sa.Column("uploaded_at", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_pdf_documents_subject", "pdf_documents", ["subject"], unique=False)

    op.create_table(
        "pdf_questions",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("pdf_id", sa.String(length=64), nullable=False),
        sa.Column("question_number", sa.Integer(), nullable=False),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("topic", sa.String(length=255), nullable=False),
        sa.Column("difficulty", sa.String(length=24), nullable=False),
        sa.Column("context_snippet", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["pdf_id"], ["pdf_documents.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_pdf_questions_pdf_id", "pdf_questions", ["pdf_id"], unique=False)

    op.create_table(
        "interview_sessions",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("student_id", sa.String(length=64), nullable=False),
        sa.Column("pdf_id", sa.String(length=64), nullable=True),
        sa.Column("pdf_title", sa.String(length=255), nullable=False),
        sa.Column("pdf_subject", sa.String(length=120), nullable=False),
        sa.Column("track", sa.String(length=24), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("questions", sa.JSON(), nullable=False),
        sa.Column("coaching_report", sa.JSON(), nullable=False),
        sa.Column("overall_score", sa.Integer(), nullable=False),
        sa.Column("technical_score", sa.Integer(), nullable=False),
        sa.Column("delivery_score", sa.Integer(), nullable=False),
        sa.Column("started_at", sa.String(length=64), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["pdf_id"], ["pdf_documents.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["student_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_interview_sessions_pdf_id", "interview_sessions", ["pdf_id"], unique=False)
    op.create_index("ix_interview_sessions_student_id", "interview_sessions", ["student_id"], unique=False)

    op.create_table(
        "assessments",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("student_id", sa.String(length=64), nullable=False),
        sa.Column("session_id", sa.String(length=64), nullable=True),
        sa.Column("student_name", sa.String(length=120), nullable=False),
        sa.Column("roll_number", sa.String(length=64), nullable=False),
        sa.Column("department", sa.String(length=120), nullable=False),
        sa.Column("batch_name", sa.String(length=64), nullable=False),
        sa.Column("project_title", sa.String(length=255), nullable=False),
        sa.Column("assessment_type", sa.String(length=64), nullable=False),
        sa.Column("completion_date", sa.String(length=64), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("code_understanding", sa.Integer(), nullable=False),
        sa.Column("speaking_delivery", sa.Integer(), nullable=False),
        sa.Column("review_status", sa.String(length=32), nullable=False),
        sa.Column("faculty_notes", sa.Text(), nullable=True),
        sa.Column("reviewed_by", sa.String(length=120), nullable=True),
        sa.Column("question_summary", sa.Text(), nullable=False),
        sa.Column("student_response_snippet", sa.Text(), nullable=False),
        sa.Column("ai_evaluation_summary", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["session_id"], ["interview_sessions.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["student_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_assessments_batch_name", "assessments", ["batch_name"], unique=False)
    op.create_index("ix_assessments_review_status", "assessments", ["review_status"], unique=False)
    op.create_index("ix_assessments_student_id", "assessments", ["student_id"], unique=False)

    op.create_table(
        "exam_papers",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("subject", sa.String(length=120), nullable=False),
        sa.Column("batch_name", sa.String(length=64), nullable=False),
        sa.Column("assigned_batches", sa.JSON(), nullable=False),
        sa.Column("assigned_student_ids", sa.JSON(), nullable=False),
        sa.Column("total_marks", sa.Integer(), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False),
        sa.Column("exam_date", sa.String(length=64), nullable=False),
        sa.Column("start_time", sa.String(length=32), nullable=False),
        sa.Column("end_time", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("questions", sa.JSON(), nullable=False),
        sa.Column("created_date", sa.String(length=64), nullable=False),
        sa.Column("created_by", sa.String(length=120), nullable=False),
        sa.Column("results_released", sa.Boolean(), nullable=False),
        sa.Column("instructions", sa.JSON(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_exam_papers_status", "exam_papers", ["status"], unique=False)

    op.create_table(
        "exam_submissions",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("paper_id", sa.String(length=64), nullable=False),
        sa.Column("student_id", sa.String(length=64), nullable=False),
        sa.Column("student_name", sa.String(length=120), nullable=False),
        sa.Column("roll_number", sa.String(length=64), nullable=False),
        sa.Column("batch_name", sa.String(length=64), nullable=False),
        sa.Column("submitted_at", sa.String(length=64), nullable=False),
        sa.Column("time_spent_seconds", sa.Integer(), nullable=False),
        sa.Column("auto_score", sa.Integer(), nullable=False),
        sa.Column("manual_marks_override", sa.Integer(), nullable=True),
        sa.Column("final_score", sa.Integer(), nullable=False),
        sa.Column("total_marks", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("proctor_alerts", sa.JSON(), nullable=False),
        sa.Column("answers", sa.JSON(), nullable=False),
        sa.Column("faculty_notes", sa.Text(), nullable=True),
        sa.Column("evaluated_by", sa.String(length=120), nullable=True),
        sa.Column("evaluation_date", sa.String(length=64), nullable=True),
        sa.ForeignKeyConstraint(["paper_id"], ["exam_papers.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["student_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("paper_id", "student_id", name="uq_paper_student_submission"),
    )
    op.create_index("ix_exam_submissions_paper_id", "exam_submissions", ["paper_id"], unique=False)
    op.create_index("ix_exam_submissions_status", "exam_submissions", ["status"], unique=False)
    op.create_index("ix_exam_submissions_student_id", "exam_submissions", ["student_id"], unique=False)

    op.create_table(
        "recordings",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("owner_user_id", sa.String(length=64), nullable=False),
        sa.Column("session_id", sa.String(length=64), nullable=True),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("stored_filename", sa.String(length=255), nullable=False),
        sa.Column("content_type", sa.String(length=64), nullable=False),
        sa.Column("file_size_bytes", sa.Integer(), nullable=False),
        sa.Column("duration_seconds", sa.Integer(), nullable=False),
        sa.Column("question_markers", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["owner_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["session_id"], ["interview_sessions.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("stored_filename"),
    )
    op.create_index("ix_recordings_owner_user_id", "recordings", ["owner_user_id"], unique=False)
    op.create_index("ix_recordings_session_id", "recordings", ["session_id"], unique=False)

    op.create_table(
        "feedback_comments",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("student_id", sa.String(length=64), nullable=False),
        sa.Column("author_id", sa.String(length=64), nullable=False),
        sa.Column("author_name", sa.String(length=120), nullable=False),
        sa.Column("author_role", sa.String(length=24), nullable=False),
        sa.Column("assessment_id", sa.String(length=64), nullable=True),
        sa.Column("subject_title", sa.String(length=255), nullable=False),
        sa.Column("comment_text", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["assessment_id"], ["assessments.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["student_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_feedback_comments_assessment_id", "feedback_comments", ["assessment_id"], unique=False)
    op.create_index("ix_feedback_comments_student_id", "feedback_comments", ["student_id"], unique=False)

    op.create_table(
        "notifications",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("is_read", sa.Boolean(), nullable=False),
        sa.Column("link_page", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_notifications_is_read", "notifications", ["is_read"], unique=False)
    op.create_index("ix_notifications_user_id", "notifications", ["user_id"], unique=False)

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("actor_user_id", sa.String(length=64), nullable=True),
        sa.Column("actor_role", sa.String(length=24), nullable=False),
        sa.Column("actor_name", sa.String(length=120), nullable=False),
        sa.Column("action", sa.String(length=64), nullable=False),
        sa.Column("target", sa.String(length=255), nullable=False),
        sa.Column("details", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["actor_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"], unique=False)


def downgrade() -> None:
    op.drop_table("audit_logs")
    op.drop_table("notifications")
    op.drop_table("feedback_comments")
    op.drop_table("recordings")
    op.drop_table("exam_submissions")
    op.drop_table("exam_papers")
    op.drop_table("assessments")
    op.drop_table("interview_sessions")
    op.drop_table("pdf_questions")
    op.drop_table("pdf_documents")
    op.drop_table("users")
    op.drop_table("batches")
