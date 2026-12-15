import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.rate_limit import limit_requests
from app.core.security import get_current_user, require_roles
from app.database import get_db
from app.models.academic import Assessment, InterviewSession, PdfDocument
from app.models.user import User
from app.routers.mappers import (
    create_notification,
    is_pdf_assigned_to_student,
    record_audit_log,
    session_to_out,
    today_label,
)
from app.schemas.interview import (
    InterviewFollowUpRequest,
    InterviewReportRequest,
    InterviewSessionOut,
    InterviewStartRequest,
)
from app.services.gemini_service import (
    evaluate_interview_session,
    generate_five_pdf_questions,
    generate_follow_up_question,
)

router = APIRouter(prefix="/api/v1/interviews", tags=["interviews"])


@router.post("/start")
def start_interview(
    payload: InterviewStartRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
) -> dict:
    """Return pre-saved 5 PDF questions for technical viva without regenerating them each attempt."""
    limit_requests("interview_start", settings.RATE_LIMIT_AI_PER_MINUTE)(request)
    doc = db.query(PdfDocument).options(selectinload(PdfDocument.questions)).filter(PdfDocument.id == payload.pdfId).first()
    if not doc or not is_pdf_assigned_to_student(doc, current_user):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assigned viva PDF not found.")

    if payload.track == "hr":
        topics = list(doc.key_topics or [doc.subject])
        questions = [
            {
                "id": f"hr-{idx + 1}",
                "questionNumber": idx + 1,
                "questionText": prompt,
                "topic": "Behavioral & Engineering Collaboration",
                "difficulty": "Medium",
            }
            for idx, prompt in enumerate(
                [
                    f"Tell me about a time you solved a difficult debugging challenge while studying {doc.subject}.",
                    "How do you prioritize correctness versus delivery deadline when a requirement changes late?",
                    f"Explain a complex concept from {topics[0]} to a teammate who has never seen it.",
                    "Describe constructive technical feedback you received and what concrete change you made.",
                    "What part of your technical readiness are you actively strengthening this month?",
                ]
            )
        ]
        return {"pdfId": doc.id, "pdfTitle": doc.title, "track": payload.track, "questions": questions, "reusedSavedQuestions": False}

    # Technical or subject track: reuse saved PdfQuestion rows first!
    saved = sorted(doc.questions, key=lambda item: item.question_number)
    if saved:
        questions = [
            {
                "id": q.id,
                "questionNumber": q.question_number,
                "questionText": q.question_text,
                "topic": q.topic,
                "difficulty": q.difficulty,
                "contextSnippet": q.context_snippet,
            }
            for q in saved
        ]
        return {"pdfId": doc.id, "pdfTitle": doc.title, "track": payload.track, "questions": questions, "reusedSavedQuestions": True}

    generated, _ = generate_five_pdf_questions(doc.title, doc.subject, doc.extracted_text, list(doc.key_topics or []))
    questions = [{**q, "id": f"pq-{uuid.uuid4().hex[:8]}"} for q in generated]
    return {"pdfId": doc.id, "pdfTitle": doc.title, "track": payload.track, "questions": questions, "reusedSavedQuestions": False}


@router.post("/follow-up")
def create_follow_up(
    payload: InterviewFollowUpRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
) -> dict:
    limit_requests("interview_followup", settings.RATE_LIMIT_AI_PER_MINUTE)(request)
    doc = db.query(PdfDocument).filter(PdfDocument.id == payload.pdfId).first()
    if not doc or not is_pdf_assigned_to_student(doc, current_user):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assigned viva PDF not found.")

    follow_up = generate_follow_up_question(
        question_text=payload.questionText,
        topic=payload.topic,
        student_answer=payload.studentAnswer,
        pdf_context=doc.extracted_text,
    )
    return {"followUpQuestion": follow_up}


@router.post("/evaluate", response_model=InterviewSessionOut, status_code=status.HTTP_201_CREATED)
def evaluate_and_save_interview(
    payload: InterviewReportRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
) -> InterviewSessionOut:
    """Evaluate completed student interview answers, persist session + assessment, and update readiness."""
    limit_requests("interview_eval", settings.RATE_LIMIT_AI_PER_MINUTE)(request)
    doc = db.query(PdfDocument).filter(PdfDocument.id == payload.pdfId).first()
    if not doc or not is_pdf_assigned_to_student(doc, current_user):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assigned viva PDF not found.")

    q_dicts = [q.model_dump() for q in payload.questions]
    speech_dict = payload.speechMetrics.model_dump() if payload.speechMetrics else {"hasSpeechData": False}
    report, evaluated_qs, overall, tech, delivery, _ = evaluate_interview_session(
        pdf_title=doc.title,
        track=payload.track,
        questions=q_dicts,
        speech_metrics=speech_dict,
    )

    session = InterviewSession(
        id=f"sess-{uuid.uuid4().hex[:10]}",
        student_id=current_user.id,
        pdf_id=doc.id,
        pdf_title=doc.title,
        pdf_subject=doc.subject,
        track=payload.track,
        status="completed",
        questions=evaluated_qs,
        coaching_report=report,
        overall_score=overall,
        technical_score=tech,
        delivery_score=delivery,
        started_at=today_label(),
    )
    db.add(session)
    db.flush()

    first_q = evaluated_qs[0] if evaluated_qs else {}
    assessment = Assessment(
        id=f"asmt-{uuid.uuid4().hex[:10]}",
        student_id=current_user.id,
        session_id=session.id,
        student_name=current_user.name,
        roll_number=current_user.roll_number or "-",
        department=current_user.department,
        batch_name=current_user.batch_name,
        project_title=doc.title,
        assessment_type="HR Mock" if payload.track == "hr" else "PDF Viva",
        completion_date=today_label(),
        score=overall,
        code_understanding=tech,
        speaking_delivery=delivery,
        review_status="Pending Review",
        question_summary=str(first_q.get("questionText") or doc.title)[:500],
        student_response_snippet=str(first_q.get("studentAnswer") or "Completed response")[:500],
        ai_evaluation_summary=str(report.get("executiveSummary") or "Evaluated"),
    )
    db.add(assessment)

    # Update rolling student readiness metrics server-side
    current_user.completed_sessions += 1
    current_user.code_understanding_score = round((current_user.code_understanding_score + tech) / 2)
    current_user.speaking_delivery_score = round((current_user.speaking_delivery_score + delivery) / 2)
    combined = round((current_user.code_understanding_score + current_user.speaking_delivery_score) / 2)
    current_user.readiness_status = (
        "Placement Ready" if combined >= 78 else "On Track" if combined >= 60 else "Needs Practice"
    )
    current_user.last_activity = "Completed AI Viva"

    create_notification(
        db,
        current_user.id,
        "Interview Evaluated",
        f"Your {payload.track} viva for '{doc.title}' scored {overall}%.",
        category="interview",
        link_page="interview-prep",
    )
    record_audit_log(db, current_user, "interview_completed", doc.title, f"Overall score {overall}%")
    db.commit()
    db.refresh(session)
    return InterviewSessionOut(**session_to_out(session, current_user))


@router.get("/sessions", response_model=list[InterviewSessionOut])
def list_interview_sessions(
    student_id: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[InterviewSessionOut]:
    q = db.query(InterviewSession)
    if current_user.role == "student":
        q = q.filter(InterviewSession.student_id == current_user.id)
    elif student_id:
        q = q.filter(InterviewSession.student_id == student_id)

    sessions = q.order_by(InterviewSession.completed_at.desc()).limit(100).all()
    owner_ids = {s.student_id for s in sessions}
    owners = {u.id: u for u in db.query(User).filter(User.id.in_(owner_ids)).all()} if owner_ids else {}
    return [InterviewSessionOut(**session_to_out(s, owners.get(s.student_id))) for s in sessions]
