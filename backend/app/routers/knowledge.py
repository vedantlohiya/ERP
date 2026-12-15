import json
import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.rate_limit import limit_requests
from app.core.security import get_current_user, require_admin_or_faculty
from app.database import get_db
from app.models.academic import PdfDocument, PdfQuestion
from app.models.user import User
from app.routers.mappers import (
    create_notification,
    is_pdf_assigned_to_student,
    pdf_to_out,
    record_audit_log,
    today_label,
)
from app.schemas.knowledge import (
    GeneratePdfQuestionsRequest,
    KnowledgeAskRequest,
    KnowledgeAskResponse,
    PdfAssignRequest,
    PdfDocumentOut,
    UpdatePdfQuestionsRequest,
)
from app.services.gemini_service import answer_knowledge_query, generate_five_pdf_questions
from app.services.pdf_service import extract_pdf_content
from app.services.storage_service import delete_stored_file, validate_and_save_pdf

router = APIRouter(prefix="/api/v1", tags=["knowledge"])


def _replace_pdf_questions(db: Session, pdf: PdfDocument, questions: list[dict]) -> None:
    db.query(PdfQuestion).filter(PdfQuestion.pdf_id == pdf.id).delete()
    for idx, q in enumerate(questions[:15], start=1):
        db.add(
            PdfQuestion(
                id=q.get("id") or f"pq-{uuid.uuid4().hex[:8]}",
                pdf_id=pdf.id,
                question_number=int(q.get("questionNumber", idx)),
                question_text=str(q["questionText"]).strip(),
                topic=str(q.get("topic") or pdf.subject)[:255],
                difficulty=q.get("difficulty") if q.get("difficulty") in {"Easy", "Medium", "Hard"} else "Medium",
                context_snippet=q.get("contextSnippet"),
            )
        )


def _notify_assigned_students(db: Session, pdf: PdfDocument) -> None:
    if pdf.status == "Draft":
        return
    students = db.query(User).filter(User.role == "student").all()
    for s in students:
        if is_pdf_assigned_to_student(pdf, s):
            create_notification(
                db,
                s.id,
                "Viva PDF Assigned",
                f"'{pdf.title}' has been assigned to your cohort for interview practice.",
                category="academic",
                link_page="interview-prep",
            )


@router.get("/pdfs", response_model=list[PdfDocumentOut])
def list_pdfs(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[PdfDocumentOut]:
    docs = (
        db.query(PdfDocument)
        .options(selectinload(PdfDocument.questions))
        .order_by(PdfDocument.created_at.desc())
        .all()
    )
    if current_user.role in {"admin", "faculty"}:
        return [PdfDocumentOut(**pdf_to_out(d)) for d in docs]
    return [PdfDocumentOut(**pdf_to_out(d)) for d in docs if is_pdf_assigned_to_student(d, current_user)]


@router.post("/pdfs/upload", response_model=PdfDocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_pdf(
    request: Request,
    file: UploadFile = File(...),
    title: str = Form(...),
    subject: str = Form(default="Computer Science"),
    targetType: str = Form(default="batch"),
    assignedBatchesJson: str = Form(default="[]"),
    assignedClass: str = Form(default="Computer Science"),
    assignedStudentIdsJson: str = Form(default="[]"),
    autoGenerateQuestions: bool = Form(default=True),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_faculty),
) -> PdfDocumentOut:
    """Upload PDF, extract text with pypdf, optionally generate & store 5 questions once."""
    limit_requests("pdf_upload", settings.RATE_LIMIT_AI_PER_MINUTE)(request)
    raw = await file.read()
    try:
        assigned_batches = json.loads(assignedBatchesJson) if assignedBatchesJson else []
        assigned_students = json.loads(assignedStudentIdsJson) if assignedStudentIdsJson else []
        stored_rel, _, file_size_label = validate_and_save_pdf(raw, file.filename or "document.pdf")
        extracted = extract_pdf_content(raw, fallback_title=title)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid assignment JSON.") from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    pdf_id = f"pdf-{uuid.uuid4().hex[:8]}"
    status_value = "Assigned" if (assigned_batches or assigned_students) else "Ready"
    doc = PdfDocument(
        id=pdf_id,
        title=title.strip()[:255],
        subject=subject.strip()[:120],
        file_name=(file.filename or "document.pdf")[:255],
        stored_path=stored_rel,
        file_size=file_size_label,
        page_count=extracted["page_count"],
        status=status_value,
        extracted_text=extracted["extracted_text"],
        summary=extracted["summary"],
        key_topics=extracted["key_topics"],
        target_type=targetType if targetType in {"batch", "class", "student"} else "batch",
        assigned_batches=assigned_batches if isinstance(assigned_batches, list) else [],
        assigned_class=assignedClass.strip()[:120],
        assigned_student_ids=assigned_students if isinstance(assigned_students, list) else [],
        created_by=current_user.name,
        owner_id=current_user.id,
        uploaded_at=today_label(),
    )
    db.add(doc)
    db.flush()

    if autoGenerateQuestions:
        questions, _ = generate_five_pdf_questions(
            doc.title, doc.subject, doc.extracted_text, doc.key_topics
        )
        _replace_pdf_questions(db, doc, questions)

    if status_value == "Assigned":
        _notify_assigned_students(db, doc)

    record_audit_log(db, current_user, "pdf_uploaded", doc.title, f"{doc.page_count} pages extracted")
    db.commit()
    db.refresh(doc)
    doc = (
        db.query(PdfDocument)
        .options(selectinload(PdfDocument.questions))
        .filter(PdfDocument.id == doc.id)
        .first()
    )
    return PdfDocumentOut(**pdf_to_out(doc))


@router.post("/pdfs/generate-questions")
def generate_questions_for_pdf(
    payload: GeneratePdfQuestionsRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_faculty),
) -> dict:
    """Generate 5 structured questions once and persist them on the PDF document if pdfId is given."""
    limit_requests("pdf_gen_questions", settings.RATE_LIMIT_AI_PER_MINUTE)(request)
    questions, is_ai = generate_five_pdf_questions(
        payload.pdfTitle, payload.subject, payload.extractedText, payload.keyTopics
    )
    persisted_questions = []
    for q in questions:
        persisted_questions.append({**q, "id": f"pq-{uuid.uuid4().hex[:8]}"})

    if payload.pdfId:
        doc = db.query(PdfDocument).filter(PdfDocument.id == payload.pdfId).first()
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF document not found.")
        _replace_pdf_questions(db, doc, persisted_questions)
        record_audit_log(db, current_user, "pdf_questions_generated", doc.title, f"Saved {len(persisted_questions)} questions")
        db.commit()

    return {"questions": persisted_questions, "isAiGenerated": is_ai}


@router.put("/pdfs/{pdf_id}/questions", response_model=PdfDocumentOut)
def update_pdf_questions(
    pdf_id: str,
    payload: UpdatePdfQuestionsRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_faculty),
) -> PdfDocumentOut:
    doc = db.query(PdfDocument).options(selectinload(PdfDocument.questions)).filter(PdfDocument.id == pdf_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF document not found.")

    _replace_pdf_questions(db, doc, [q.model_dump() for q in payload.questions])
    record_audit_log(db, current_user, "pdf_questions_updated", doc.title, f"Updated {len(payload.questions)} questions")
    db.commit()
    doc = db.query(PdfDocument).options(selectinload(PdfDocument.questions)).filter(PdfDocument.id == pdf_id).first()
    return PdfDocumentOut(**pdf_to_out(doc))


@router.post("/pdfs/{pdf_id}/assign", response_model=PdfDocumentOut)
def assign_pdf(
    pdf_id: str,
    payload: PdfAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_faculty),
) -> PdfDocumentOut:
    doc = db.query(PdfDocument).options(selectinload(PdfDocument.questions)).filter(PdfDocument.id == pdf_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF document not found.")

    doc.target_type = payload.targetType
    doc.assigned_batches = payload.assignedBatches
    doc.assigned_student_ids = payload.assignedStudentIds
    doc.status = "Assigned"
    _notify_assigned_students(db, doc)
    record_audit_log(db, current_user, "pdf_assigned", doc.title, f"Target {doc.target_type}")
    db.commit()
    doc = db.query(PdfDocument).options(selectinload(PdfDocument.questions)).filter(PdfDocument.id == pdf_id).first()
    return PdfDocumentOut(**pdf_to_out(doc))


@router.delete("/pdfs/{pdf_id}")
def delete_pdf(
    pdf_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_faculty),
) -> dict:
    doc = db.query(PdfDocument).filter(PdfDocument.id == pdf_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF document not found.")
    delete_stored_file(doc.stored_path, "pdfs")
    title = doc.title
    db.delete(doc)
    record_audit_log(db, current_user, "pdf_deleted", title, f"Deleted {pdf_id}")
    db.commit()
    return {"deleted": True, "id": pdf_id}


@router.post("/knowledge/ask", response_model=KnowledgeAskResponse)
def ask_knowledge_hub(
    payload: KnowledgeAskRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> KnowledgeAskResponse:
    limit_requests("knowledge_ask", settings.RATE_LIMIT_AI_PER_MINUTE)(request)
    doc = db.query(PdfDocument).filter(PdfDocument.id == payload.documentId).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    if current_user.role == "student" and not is_pdf_assigned_to_student(doc, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to query this document.",
        )

    result = answer_knowledge_query(
        doc_id=doc.id,
        doc_title=doc.title,
        extracted_text=doc.extracted_text,
        key_topics=list(doc.key_topics or []),
        query=payload.query,
        mode=payload.mode,
    )
    return KnowledgeAskResponse(**result)
