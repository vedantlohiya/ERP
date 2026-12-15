import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.core.security import require_roles
from app.database import get_db
from app.models.academic import Assessment, ExamPaper, ExamSubmission, InterviewSession, Notification, PdfDocument
from app.models.user import User
from app.routers.mappers import (
    assessment_to_out,
    create_notification,
    is_paper_assigned_to_student,
    is_pdf_assigned_to_student,
    paper_to_out,
    pdf_to_out,
    record_audit_log,
    submission_to_out,
    today_label,
    user_to_out,
)
from app.schemas.academic import ExamSubmissionIn, ExamSubmissionOut
from app.services.compass_service import build_student_compass

router = APIRouter(prefix="/api/v1/students", tags=["students"])


@router.get("/dashboard")
def get_student_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
) -> dict:
    """Return authenticated student's own academic dashboard, assigned PDFs, assessments, and unread notifications."""
    pdfs = (
        db.query(PdfDocument)
        .options(selectinload(PdfDocument.questions))
        .order_by(PdfDocument.created_at.desc())
        .all()
    )
    assigned_pdfs = [pdf_to_out(p) for p in pdfs if is_pdf_assigned_to_student(p, current_user)]

    recent_assessments = (
        db.query(Assessment)
        .filter(Assessment.student_id == current_user.id)
        .order_by(Assessment.created_at.desc())
        .limit(10)
        .all()
    )
    unread_count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .count()
    )
    compass = build_student_compass(db, current_user)
    return {
        "student": user_to_out(current_user),
        "assignedPdfs": assigned_pdfs,
        "recentAssessments": [assessment_to_out(a) for a in recent_assessments],
        "unreadNotifications": unread_count,
        "compass": compass,
    }


@router.get("/assigned-pdfs")
def list_assigned_pdfs(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
) -> list[dict]:
    pdfs = (
        db.query(PdfDocument)
        .options(selectinload(PdfDocument.questions))
        .order_by(PdfDocument.created_at.desc())
        .all()
    )
    return [pdf_to_out(p) for p in pdfs if is_pdf_assigned_to_student(p, current_user)]


@router.get("/compass")
def get_my_compass(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
) -> dict:
    return build_student_compass(db, current_user)


@router.get("/leaderboard")
def get_leaderboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student", "admin", "faculty")),
) -> list[dict]:
    """Cohort readiness leaderboard exposing aggregate rankings without exposing private assessment/recording data."""
    students = (
        db.query(User)
        .filter(User.role == "student")
        .order_by(User.code_understanding_score.desc(), User.speaking_delivery_score.desc())
        .all()
    )
    rows = []
    for idx, s in enumerate(students, start=1):
        combined = round((s.code_understanding_score + s.speaking_delivery_score) / 2)
        rows.append(
            {
                "rank": idx,
                "studentId": s.id,
                "name": s.name,
                "batch": s.batch_name,
                "score": combined,
                "codeUnderstandingScore": s.code_understanding_score,
                "speakingDeliveryScore": s.speaking_delivery_score,
                "completedSessions": s.completed_sessions,
                "readinessStatus": s.readiness_status,
                "isCurrentUser": s.id == current_user.id,
            }
        )
    return rows


@router.get("/exams")
def get_student_exams(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
) -> dict:
    papers = db.query(ExamPaper).all()
    visible_papers = [paper_to_out(p) for p in papers if is_paper_assigned_to_student(p, current_user)]
    # Strip MCQ correct answers before releasing until submitted/released
    sanitized_papers = []
    for p in visible_papers:
        clean_qs = []
        for q in p["questions"]:
            q_copy = dict(q)
            q_copy.pop("correctOptionIndex", None)
            clean_qs.append(q_copy)
        p_copy = dict(p)
        p_copy["questions"] = clean_qs
        sanitized_papers.append(p_copy)

    my_submissions = (
        db.query(ExamSubmission).filter(ExamSubmission.student_id == current_user.id).all()
    )
    released_map = {p.id: p.results_released for p in papers}
    sub_outs = []
    for sub in my_submissions:
        out = submission_to_out(sub)
        if not released_map.get(sub.paper_id, False) and sub.status != "evaluated":
            out["facultyNotes"] = None
        sub_outs.append(out)

    return {"papers": sanitized_papers, "submissions": sub_outs}


@router.post("/exams/submit", response_model=ExamSubmissionOut, status_code=status.HTTP_201_CREATED)
def submit_exam(
    payload: ExamSubmissionIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
) -> ExamSubmissionOut:
    paper = db.query(ExamPaper).filter(ExamPaper.id == payload.paperId).first()
    if not paper or not is_paper_assigned_to_student(paper, current_user):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assigned exam paper not found.")

    duplicate = (
        db.query(ExamSubmission)
        .filter(ExamSubmission.paper_id == paper.id, ExamSubmission.student_id == current_user.id)
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already submitted this examination.",
        )

    # Server-authoritative MCQ auto-scoring
    question_lookup = {q.get("id"): q for q in (paper.questions or []) if isinstance(q, dict)}
    auto_score = 0
    for ans in payload.answers:
        q_meta = question_lookup.get(ans.get("questionId"))
        if not q_meta:
            continue
        if q_meta.get("type") == "mcq" and q_meta.get("correctOptionIndex") is not None:
            if ans.get("selectedOptionIndex") == q_meta.get("correctOptionIndex"):
                auto_score += int(q_meta.get("marks", 0))

    submission = ExamSubmission(
        id=f"sub-{uuid.uuid4().hex[:10]}",
        paper_id=paper.id,
        student_id=current_user.id,
        student_name=current_user.name,
        roll_number=current_user.roll_number or "-",
        batch_name=current_user.batch_name,
        submitted_at=today_label(),
        time_spent_seconds=payload.timeSpentSeconds,
        auto_score=auto_score,
        final_score=auto_score,
        total_marks=paper.total_marks,
        status="submitted",
        proctor_alerts=payload.proctorAlerts,
        answers=payload.answers,
    )
    db.add(submission)
    current_user.last_activity = "Submitted exam"
    create_notification(
        db,
        current_user.id,
        "Exam Submitted",
        f"Your submission for '{paper.name}' was recorded.",
        category="exam",
        link_page="exams",
    )
    record_audit_log(db, current_user, "exam_submitted", paper.name, f"Auto score {auto_score}/{paper.total_marks}")
    db.commit()
    db.refresh(submission)
    return ExamSubmissionOut(**submission_to_out(submission))
