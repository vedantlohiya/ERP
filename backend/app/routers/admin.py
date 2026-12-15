import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rate_limit import limit_requests
from app.core.security import require_admin_or_faculty
from app.database import get_db
from app.models.academic import Assessment, AuditLog, ExamPaper, ExamSubmission, InterviewSession
from app.models.user import Batch, User
from app.routers.mappers import (
    assessment_to_out,
    batch_to_out,
    create_notification,
    paper_to_out,
    record_audit_log,
    submission_to_out,
    today_label,
    user_to_out,
)
from app.schemas.academic import (
    AssessmentOut,
    AssessmentReviewUpdate,
    BatchCreateRequest,
    BatchOut,
    ExamPaperIn,
    ExamPaperOut,
    ExamSubmissionEvaluate,
    ExamSubmissionOut,
)
from app.services.compass_service import build_admin_cohort_compass, build_student_compass
from app.services.gemini_service import generate_cohort_brief

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])


class CohortBriefRequest(BaseModel):
    batch: str = Field(default="All", max_length=64)


@router.get("/students")
def list_students(
    batch: str | None = Query(default=None),
    search: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_faculty),
) -> dict:
    q = db.query(User).filter(User.role == "student")
    if batch and batch.lower() != "all":
        q = q.filter(User.batch_name == batch)
    if search:
        pattern = f"%{search.strip()}%"
        q = q.filter((User.name.ilike(pattern)) | (User.roll_number.ilike(pattern)) | (User.email.ilike(pattern)))

    total = q.count()
    items = (
        q.order_by(User.code_understanding_score.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return {
        "items": [user_to_out(s) for s in items],
        "total": total,
        "page": page,
        "pageSize": page_size,
    }


@router.get("/students/{student_id}")
def get_student_detail(
    student_id: str,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_faculty),
) -> dict:
    student = db.query(User).filter(User.id == student_id, User.role == "student").first()
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student record not found.")

    assessments = (
        db.query(Assessment)
        .filter(Assessment.student_id == student.id)
        .order_by(Assessment.created_at.desc())
        .all()
    )
    sessions = (
        db.query(InterviewSession)
        .filter(InterviewSession.student_id == student.id)
        .order_by(InterviewSession.completed_at.desc())
        .limit(10)
        .all()
    )
    return {
        "student": user_to_out(student),
        "compass": build_student_compass(db, student),
        "assessments": [assessment_to_out(a) for a in assessments],
        "recentSessionCount": len(sessions),
    }


@router.get("/batches", response_model=list[BatchOut])
def list_batches(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_faculty),
) -> list[BatchOut]:
    batches = db.query(Batch).order_by(Batch.name.asc()).all()
    return [BatchOut(**batch_to_out(b)) for b in batches]


@router.post("/batches", response_model=BatchOut, status_code=status.HTTP_201_CREATED)
def create_batch(
    payload: BatchCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_faculty),
) -> BatchOut:
    existing = db.query(Batch).filter(Batch.name == payload.name.strip()).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Batch already exists.")
    batch = Batch(
        id=f"batch-{uuid.uuid4().hex[:8]}",
        name=payload.name.strip(),
        department=payload.department.strip(),
        total_students=0,
        completed_assessments=0,
        average_readiness=0,
        needs_practice_count=0,
    )
    db.add(batch)
    record_audit_log(db, current_user, "batch_created", batch.name, batch.department)
    db.commit()
    db.refresh(batch)
    return BatchOut(**batch_to_out(batch))


@router.get("/assessments", response_model=list[AssessmentOut])
def list_assessments(
    batch: str | None = Query(default=None),
    review_status: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_faculty),
) -> list[AssessmentOut]:
    q = db.query(Assessment)
    if batch and batch.lower() != "all":
        q = q.filter(Assessment.batch_name == batch)
    if review_status and review_status.lower() != "all":
        q = q.filter(Assessment.review_status == review_status)
    rows = q.order_by(Assessment.created_at.desc()).limit(100).all()
    return [AssessmentOut(**assessment_to_out(a)) for a in rows]


@router.patch("/assessments/{assessment_id}", response_model=AssessmentOut)
def review_assessment(
    assessment_id: str,
    payload: AssessmentReviewUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_faculty),
) -> AssessmentOut:
    assessment = db.query(Assessment).filter(Assessment.id == assessment_id).first()
    if not assessment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assessment not found.")

    assessment.review_status = payload.reviewStatus
    if payload.facultyNotes is not None:
        assessment.faculty_notes = payload.facultyNotes
    assessment.reviewed_by = current_user.name

    create_notification(
        db,
        assessment.student_id,
        "Assessment Reviewed",
        f"{current_user.name} reviewed '{assessment.project_title}'.",
        category="feedback",
        link_page="performance",
    )
    record_audit_log(db, current_user, "assessment_reviewed", assessment.student_name, assessment.project_title)
    db.commit()
    db.refresh(assessment)
    return AssessmentOut(**assessment_to_out(assessment))


@router.get("/papers", response_model=list[ExamPaperOut])
def list_papers(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_faculty),
) -> list[ExamPaperOut]:
    papers = db.query(ExamPaper).all()
    return [ExamPaperOut(**paper_to_out(p)) for p in papers]


@router.post("/papers", response_model=ExamPaperOut, status_code=status.HTTP_201_CREATED)
def upsert_paper(
    payload: ExamPaperIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_faculty),
) -> ExamPaperOut:
    paper = db.query(ExamPaper).filter(ExamPaper.id == payload.id).first() if payload.id else None
    if paper:
        paper.name = payload.name
        paper.subject = payload.subject
        paper.batch_name = payload.batch
        paper.assigned_batches = payload.assignedBatches
        paper.assigned_student_ids = payload.assignedStudentIds
        paper.total_marks = payload.totalMarks
        paper.duration_minutes = payload.durationMinutes
        paper.exam_date = payload.examDate
        paper.start_time = payload.startTime
        paper.end_time = payload.endTime
        paper.status = payload.status
        paper.questions = payload.questions
        paper.results_released = payload.resultsReleased
        paper.instructions = payload.instructions
        action = "paper_updated"
    else:
        paper = ExamPaper(
            id=payload.id or f"paper-{uuid.uuid4().hex[:8]}",
            name=payload.name,
            subject=payload.subject,
            batch_name=payload.batch,
            assigned_batches=payload.assignedBatches,
            assigned_student_ids=payload.assignedStudentIds,
            total_marks=payload.totalMarks,
            duration_minutes=payload.durationMinutes,
            exam_date=payload.examDate,
            start_time=payload.startTime,
            end_time=payload.endTime,
            status=payload.status,
            questions=payload.questions,
            created_date=today_label(),
            created_by=current_user.name,
            results_released=payload.resultsReleased,
            instructions=payload.instructions,
        )
        db.add(paper)
        action = "paper_created"

    record_audit_log(db, current_user, action, paper.name, f"Status: {paper.status}")
    db.commit()
    db.refresh(paper)
    return ExamPaperOut(**paper_to_out(paper))


@router.post("/papers/{paper_id}/toggle-release", response_model=ExamPaperOut)
def toggle_release_results(
    paper_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_faculty),
) -> ExamPaperOut:
    paper = db.query(ExamPaper).filter(ExamPaper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam paper not found.")
    paper.results_released = not paper.results_released
    record_audit_log(db, current_user, "exam_results_toggled", paper.name, f"Released={paper.results_released}")
    db.commit()
    db.refresh(paper)
    return ExamPaperOut(**paper_to_out(paper))


@router.delete("/papers/{paper_id}")
def delete_paper(
    paper_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_faculty),
) -> dict:
    paper = db.query(ExamPaper).filter(ExamPaper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam paper not found.")
    name = paper.name
    db.delete(paper)
    record_audit_log(db, current_user, "paper_deleted", name, f"Deleted {paper_id}")
    db.commit()
    return {"deleted": True, "id": paper_id}


@router.get("/submissions", response_model=list[ExamSubmissionOut])
def list_submissions(
    paper_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_faculty),
) -> list[ExamSubmissionOut]:
    q = db.query(ExamSubmission)
    if paper_id:
        q = q.filter(ExamSubmission.paper_id == paper_id)
    rows = q.all()
    return [ExamSubmissionOut(**submission_to_out(s)) for s in rows]


@router.patch("/submissions/{submission_id}", response_model=ExamSubmissionOut)
def evaluate_submission(
    submission_id: str,
    payload: ExamSubmissionEvaluate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_faculty),
) -> ExamSubmissionOut:
    sub = db.query(ExamSubmission).filter(ExamSubmission.id == submission_id).first()
    if not sub:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission not found.")
    if payload.finalScore > sub.total_marks:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Final score cannot exceed total marks.")

    sub.manual_marks_override = payload.finalScore
    sub.final_score = payload.finalScore
    sub.faculty_notes = payload.facultyNotes
    sub.status = "evaluated"
    sub.evaluated_by = current_user.name
    sub.evaluation_date = today_label()

    create_notification(
        db,
        sub.student_id,
        "Exam Evaluated",
        f"Score published ({sub.final_score}/{sub.total_marks}).",
        category="exam",
        link_page="exams",
    )
    record_audit_log(db, current_user, "submission_evaluated", sub.student_name, f"Score {sub.final_score}/{sub.total_marks}")
    db.commit()
    db.refresh(sub)
    return ExamSubmissionOut(**submission_to_out(sub))


@router.get("/compass")
def get_cohort_compass(
    batch: str | None = Query(default="All"),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_faculty),
) -> dict:
    return build_admin_cohort_compass(db, batch)


@router.post("/compass/brief")
def generate_admin_cohort_brief(
    payload: CohortBriefRequest,
    request: Request,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_faculty),
) -> dict:
    limit_requests("ai_cohort_brief", settings.RATE_LIMIT_AI_PER_MINUTE)(request)
    compass = build_admin_cohort_compass(db, payload.batch)
    return generate_cohort_brief(payload.batch, compass["metrics"])


@router.get("/reports")
def get_admin_reports(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_faculty),
) -> dict:
    compass = build_admin_cohort_compass(db, "All")
    batches = db.query(Batch).all()
    papers = db.query(ExamPaper).count()
    submissions = db.query(ExamSubmission).count()
    return {
        "overview": compass["metrics"],
        "batches": [batch_to_out(b) for b in batches],
        "examSummary": {
            "totalPapers": papers,
            "totalSubmissions": submissions,
        },
        "skillGaps": compass["skillGaps"],
    }


@router.get("/audit-logs")
def get_audit_logs(
    limit: int = Query(default=40, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_faculty),
) -> list[dict]:
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [
        {
            "id": row.id,
            "timestamp": row.created_at.isoformat(),
            "actorRole": row.actor_role,
            "actorName": row.actor_name,
            "action": row.action,
            "target": row.target,
            "details": row.details,
        }
        for row in rows
    ]
