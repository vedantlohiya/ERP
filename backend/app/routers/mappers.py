import uuid
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.academic import (
    Assessment,
    AuditLog,
    ExamPaper,
    ExamSubmission,
    FeedbackComment,
    InterviewSession,
    Notification,
    PdfDocument,
    Recording,
)
from app.models.user import Batch, User


def today_label() -> str:
    return datetime.now(timezone.utc).strftime("%b %d, %Y")


def user_to_out(user: User) -> dict:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "rollNumber": user.roll_number,
        "role": user.role,
        "department": user.department,
        "batch": user.batch_name,
        "completedSessions": user.completed_sessions,
        "codeUnderstandingScore": user.code_understanding_score,
        "speakingDeliveryScore": user.speaking_delivery_score,
        "readinessStatus": user.readiness_status,
        "lastActivity": user.last_activity,
    }


def batch_to_out(batch: Batch) -> dict:
    return {
        "id": batch.id,
        "name": batch.name,
        "department": batch.department,
        "totalStudents": batch.total_students,
        "completedAssessments": batch.completed_assessments,
        "averageReadiness": batch.average_readiness,
        "needsPracticeCount": batch.needs_practice_count,
    }


def pdf_to_out(pdf: PdfDocument) -> dict:
    return {
        "id": pdf.id,
        "title": pdf.title,
        "subject": pdf.subject,
        "fileName": pdf.file_name,
        "fileSize": pdf.file_size,
        "pageCount": pdf.page_count,
        "uploadedAt": pdf.uploaded_at,
        "status": pdf.status,
        "extractedText": pdf.extracted_text,
        "summary": pdf.summary,
        "keyTopics": list(pdf.key_topics or []),
        "interviewQuestions": [
            {
                "id": q.id,
                "questionNumber": q.question_number,
                "questionText": q.question_text,
                "topic": q.topic,
                "difficulty": q.difficulty,
                "contextSnippet": q.context_snippet,
            }
            for q in sorted(pdf.questions, key=lambda item: item.question_number)
        ],
        "targetType": pdf.target_type,
        "assignedBatches": list(pdf.assigned_batches or []),
        "assignedClass": pdf.assigned_class,
        "assignedStudentIds": list(pdf.assigned_student_ids or []),
        "createdBy": pdf.created_by,
    }


def is_pdf_assigned_to_student(pdf: PdfDocument, student: User) -> bool:
    if pdf.status == "Draft":
        return False
    target_type = pdf.target_type
    if target_type == "student":
        return student.id in (pdf.assigned_student_ids or [])
    if target_type == "class":
        return (pdf.assigned_class or "").lower() == (student.department or "").lower()
    batches = pdf.assigned_batches or []
    return not batches or (student.batch_name in batches) or ("All" in batches)


def is_paper_assigned_to_student(paper: ExamPaper, student: User) -> bool:
    if paper.status not in {"published", "completed", "scheduled"}:
        return False
    if student.id in (paper.assigned_student_ids or []):
        return True
    batches = paper.assigned_batches or []
    if batches:
        return student.batch_name in batches or "All" in batches
    return paper.batch_name in {student.batch_name, "All"}


def session_to_out(session: InterviewSession, owner: User | None) -> dict:
    return {
        "id": session.id,
        "pdfDocumentId": session.pdf_id,
        "pdfTitle": session.pdf_title,
        "pdfSubject": session.pdf_subject,
        "track": session.track,
        "studentId": session.student_id,
        "studentName": owner.name if owner else "Student",
        "studentRoll": (owner.roll_number or "-") if owner else "-",
        "studentBatch": owner.batch_name if owner else "-",
        "startedAt": session.started_at,
        "completedAt": session.completed_at.isoformat(),
        "status": session.status,
        "questions": list(session.questions or []),
        "coachingReport": dict(session.coaching_report or {}),
        "overallScore": session.overall_score,
        "technicalScore": session.technical_score,
        "deliveryScore": session.delivery_score,
    }


def assessment_to_out(a: Assessment) -> dict:
    return {
        "id": a.id,
        "studentId": a.student_id,
        "studentName": a.student_name,
        "rollNumber": a.roll_number,
        "department": a.department,
        "batch": a.batch_name,
        "projectTitle": a.project_title,
        "type": a.assessment_type,
        "completionDate": a.completion_date,
        "score": a.score,
        "codeUnderstanding": a.code_understanding,
        "speakingDelivery": a.speaking_delivery,
        "reviewStatus": a.review_status,
        "facultyNotes": a.faculty_notes,
        "reviewedBy": a.reviewed_by,
        "questionSummary": a.question_summary,
        "studentResponseSnippet": a.student_response_snippet,
        "aiEvaluationSummary": a.ai_evaluation_summary,
    }


def paper_to_out(p: ExamPaper) -> dict:
    return {
        "id": p.id,
        "name": p.name,
        "subject": p.subject,
        "batch": p.batch_name,
        "assignedBatches": list(p.assigned_batches or []),
        "assignedStudentIds": list(p.assigned_student_ids or []),
        "totalMarks": p.total_marks,
        "durationMinutes": p.duration_minutes,
        "examDate": p.exam_date,
        "startTime": p.start_time,
        "endTime": p.end_time,
        "status": p.status,
        "questions": list(p.questions or []),
        "createdDate": p.created_date,
        "createdBy": p.created_by,
        "resultsReleased": p.results_released,
        "instructions": list(p.instructions or []),
    }


def submission_to_out(s: ExamSubmission) -> dict:
    return {
        "id": s.id,
        "paperId": s.paper_id,
        "studentId": s.student_id,
        "studentName": s.student_name,
        "rollNumber": s.roll_number,
        "batch": s.batch_name,
        "submittedAt": s.submitted_at,
        "timeSpentSeconds": s.time_spent_seconds,
        "autoScore": s.auto_score,
        "manualMarksOverride": s.manual_marks_override,
        "finalScore": s.final_score,
        "totalMarks": s.total_marks,
        "status": s.status,
        "proctorAlerts": list(s.proctor_alerts or []),
        "answers": list(s.answers or []),
        "facultyNotes": s.faculty_notes,
        "evaluatedBy": s.evaluated_by,
        "evaluationDate": s.evaluation_date,
    }


def recording_to_out(rec: Recording) -> dict:
    return {
        "id": rec.id,
        "ownerUserId": rec.owner_user_id,
        "sessionId": rec.session_id,
        "originalFilename": rec.original_filename,
        "contentType": rec.content_type,
        "fileSizeBytes": rec.file_size_bytes,
        "durationSeconds": rec.duration_seconds,
        "questionMarkers": list(rec.question_markers or []),
        "playbackUrl": f"/api/v1/recordings/{rec.id}/stream",
        "createdAt": rec.created_at.isoformat(),
    }


def feedback_to_out(fb: FeedbackComment) -> dict:
    return {
        "id": fb.id,
        "studentId": fb.student_id,
        "authorId": fb.author_id,
        "authorName": fb.author_name,
        "authorRole": fb.author_role,
        "assessmentId": fb.assessment_id,
        "subjectTitle": fb.subject_title,
        "commentText": fb.comment_text,
        "createdAt": fb.created_at.isoformat(),
    }


def notification_to_out(n: Notification) -> dict:
    return {
        "id": n.id,
        "userId": n.user_id,
        "title": n.title,
        "message": n.message,
        "category": n.category,
        "isRead": n.is_read,
        "linkPage": n.link_page,
        "createdAt": n.created_at.isoformat(),
    }


def record_audit_log(db: Session, actor: User | None, action: str, target: str, details: str) -> None:
    db.add(
        AuditLog(
            id=f"audit-{uuid.uuid4().hex[:10]}",
            actor_user_id=actor.id if actor else None,
            actor_role=actor.role if actor else "system",
            actor_name=actor.name if actor else "System",
            action=action,
            target=target[:255],
            details=details[:2000],
        )
    )


def create_notification(
    db: Session, user_id: str, title: str, message: str, category: str = "academic", link_page: str | None = None
) -> None:
    db.add(
        Notification(
            id=f"notif-{uuid.uuid4().hex[:10]}",
            user_id=user_id,
            title=title[:160],
            message=message,
            category=category,
            is_read=False,
            link_page=link_page,
        )
    )
