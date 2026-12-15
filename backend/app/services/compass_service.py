from sqlalchemy.orm import Session

from app.models.academic import Assessment, ExamSubmission, InterviewSession, PdfDocument
from app.models.user import User


def build_student_compass(db: Session, student: User) -> dict:
    """Compute student competency map, evidence, strengths, gaps, and next steps from DB records."""
    sessions = (
        db.query(InterviewSession)
        .filter(InterviewSession.student_id == student.id)
        .order_by(InterviewSession.completed_at.desc())
        .all()
    )
    submissions = (
        db.query(ExamSubmission)
        .filter(ExamSubmission.student_id == student.id)
        .all()
    )

    exam_pct = 0
    if submissions:
        pcts = [round((s.final_score / max(1, s.total_marks)) * 100) for s in submissions]
        exam_pct = round(sum(pcts) / len(pcts))

    competencies = [
        {
            "name": "Technical Understanding",
            "score": student.code_understanding_score,
            "evidenceCount": len(sessions) + len(submissions),
            "source": "Viva & Coding Assessments",
        },
        {
            "name": "Oral Communication",
            "score": student.speaking_delivery_score,
            "evidenceCount": len(sessions),
            "source": "Practice Interviews",
        },
        {
            "name": "Exam Performance",
            "score": exam_pct if submissions else student.code_understanding_score,
            "evidenceCount": len(submissions),
            "source": "Scheduled Examinations",
        },
    ]

    strengths = [c["name"] for c in competencies if c["score"] >= 75] or ["Consistent Participation"]
    gaps = [c["name"] for c in competencies if c["score"] < 70]
    next_actions = []
    if gaps:
        next_actions.append(f"Schedule focused viva practice targeting {gaps[0]}.")
    if len(sessions) < 3:
        next_actions.append("Complete assigned PDF viva interviews to expand verified evidence.")
    if not next_actions:
        next_actions.append("Maintain readiness by attempting timed hard-level viva tracks.")

    progress_history = [
        {
            "sessionId": s.id,
            "label": s.pdf_title,
            "score": s.overall_score,
            "date": s.started_at,
        }
        for s in reversed(sessions[:8])
    ]

    return {
        "studentId": student.id,
        "readinessStatus": student.readiness_status,
        "completedSessions": student.completed_sessions,
        "competencies": competencies,
        "strengths": strengths,
        "skillGaps": gaps,
        "recommendedNextActions": next_actions,
        "progressOverTime": progress_history,
    }


def build_admin_cohort_compass(db: Session, batch_filter: str | None = None) -> dict:
    """Compute cohort-wide readiness metrics, skill gaps, and support queue from DB."""
    student_q = db.query(User).filter(User.role == "student")
    if batch_filter and batch_filter.lower() != "all":
        student_q = student_q.filter(User.batch_name == batch_filter)
    students = student_q.order_by(User.code_understanding_score.asc()).all()

    total = len(students)
    avg_tech = round(sum(s.code_understanding_score for s in students) / total) if total else 0
    avg_delivery = round(sum(s.speaking_delivery_score for s in students) / total) if total else 0
    placement_ready = sum(1 for s in students if s.readiness_status == "Placement Ready")
    needs_practice = sum(1 for s in students if s.readiness_status == "Needs Practice")

    assessments = db.query(Assessment).all()
    if batch_filter and batch_filter.lower() != "all":
        assessments = [a for a in assessments if a.batch_name == batch_filter]

    low_tech_count = sum(1 for s in students if s.code_understanding_score < 70)
    low_delivery_count = sum(1 for s in students if s.speaking_delivery_score < 70)
    low_session_count = sum(1 for s in students if s.completed_sessions < 3)

    skill_gaps = [
        {
            "skill": "Core Architecture & Problem Solving",
            "affectedCount": low_tech_count,
            "severity": "High" if low_tech_count >= max(1, total // 3) else "Medium" if low_tech_count > 0 else "Low",
            "evidence": f"{low_tech_count} students below 70% technical score",
        },
        {
            "skill": "Structured Verbal Delivery",
            "affectedCount": low_delivery_count,
            "severity": "High" if low_delivery_count >= max(1, total // 3) else "Medium" if low_delivery_count > 0 else "Low",
            "evidence": f"{low_delivery_count} students below 70% speaking delivery",
        },
        {
            "skill": "Viva Practice Consistency",
            "affectedCount": low_session_count,
            "severity": "Medium" if low_session_count > 0 else "Low",
            "evidence": f"{low_session_count} students with fewer than 3 completed sessions",
        },
    ]

    support_queue = [
        {
            "id": s.id,
            "name": s.name,
            "rollNumber": s.roll_number or "-",
            "batch": s.batch_name or "-",
            "codeUnderstandingScore": s.code_understanding_score,
            "speakingDeliveryScore": s.speaking_delivery_score,
            "readinessStatus": s.readiness_status,
            "completedSessions": s.completed_sessions,
        }
        for s in students
        if s.readiness_status in {"Needs Practice", "On Track"}
    ][:20]

    assigned_pdfs_count = db.query(PdfDocument).count()

    return {
        "batch": batch_filter or "All",
        "metrics": {
            "totalStudents": total,
            "placementReadyCount": placement_ready,
            "needsPracticeCount": needs_practice,
            "averageCodeUnderstanding": avg_tech,
            "averageSpeakingDelivery": avg_delivery,
            "assessmentCount": len(assessments),
            "knowledgeMaterialCount": assigned_pdfs_count,
        },
        "skillGaps": skill_gaps,
        "supportQueue": support_queue,
    }
