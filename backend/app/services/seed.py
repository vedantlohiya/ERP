from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.academic import (
    Assessment,
    AuditLog,
    ExamPaper,
    FeedbackComment,
    InterviewSession,
    Notification,
    PdfDocument,
    PdfQuestion,
)
from app.models.user import Batch, User


def seed_initial_data(db: Session) -> None:
    """Populate idempotent baseline cohorts, users, PDFs (5 saved questions), exams, and notifications."""
    if db.query(User).first() is not None:
        return

    batches = [
        Batch(
            id="batch-cs-a",
            name="2026 CS-A",
            department="Computer Science",
            total_students=3,
            completed_assessments=2,
            average_readiness=78,
            needs_practice_count=1,
        ),
        Batch(
            id="batch-cs-b",
            name="2026 CS-B",
            department="Computer Science",
            total_students=2,
            completed_assessments=1,
            average_readiness=74,
            needs_practice_count=0,
        ),
    ]
    db.add_all(batches)
    db.flush()

    admin_hash = hash_password("faculty2026")
    student_hash = hash_password("student2026")

    users = [
        User(
            id="admin-01",
            name="Dr. Marcus Vance",
            email="marcus.vance@apex-tech.edu",
            roll_number="FAC-001",
            hashed_password=admin_hash,
            role="admin",
            department="Placement Cell",
            batch_id=None,
            batch_name="All",
            completed_sessions=0,
            code_understanding_score=100,
            speaking_delivery_score=100,
            readiness_status="Placement Ready",
            last_activity="Today",
        ),
        User(
            id="std-104",
            name="Vedant Lohiya",
            email="vedant.lohiya@student.edu",
            roll_number="CS26A104",
            hashed_password=student_hash,
            role="student",
            department="Computer Science",
            batch_id="batch-cs-a",
            batch_name="2026 CS-A",
            completed_sessions=4,
            code_understanding_score=84,
            speaking_delivery_score=79,
            readiness_status="Placement Ready",
            last_activity="Today",
        ),
        User(
            id="std-108",
            name="Priya Shah",
            email="priya.shah@student.edu",
            roll_number="CS26A108",
            hashed_password=student_hash,
            role="student",
            department="Computer Science",
            batch_id="batch-cs-a",
            batch_name="2026 CS-A",
            completed_sessions=3,
            code_understanding_score=75,
            speaking_delivery_score=74,
            readiness_status="On Track",
            last_activity="Yesterday",
        ),
        User(
            id="std-115",
            name="Rohan Mehta",
            email="rohan.mehta@student.edu",
            roll_number="CS26A115",
            hashed_password=student_hash,
            role="student",
            department="Computer Science",
            batch_id="batch-cs-a",
            batch_name="2026 CS-A",
            completed_sessions=1,
            code_understanding_score=58,
            speaking_delivery_score=62,
            readiness_status="Needs Practice",
            last_activity="3 days ago",
        ),
        User(
            id="std-201",
            name="Ananya Nair",
            email="ananya.nair@student.edu",
            roll_number="CS26B201",
            hashed_password=student_hash,
            role="student",
            department="Computer Science",
            batch_id="batch-cs-b",
            batch_name="2026 CS-B",
            completed_sessions=4,
            code_understanding_score=86,
            speaking_delivery_score=82,
            readiness_status="Placement Ready",
            last_activity="Today",
        ),
    ]
    db.add_all(users)
    db.flush()

    pdf = PdfDocument(
        id="pdf-dist-sys-804",
        title="Distributed Systems & Cloud Fault Tolerance (CS804)",
        subject="Computer Science",
        file_name="CS804_Distributed_Systems.pdf",
        stored_path=None,
        file_size="1.8 MB",
        page_count=14,
        status="Assigned",
        extracted_text=(
            "[Page 1]\nMODULE 1: CONSENSUS PROTOCOLS & REPLICATED STATE MACHINES\n"
            "1.1 The Raft Consensus Algorithm: Raft decomposes consensus into leader election, "
            "log replication, and safety invariants using randomized election timeouts and term numbers.\n\n"
            "[Page 4]\n1.2 CAP Theorem & Partition Tolerance: Under network partitions, distributed stores "
            "must choose between linearizability (CP) and high availability (AP).\n\n"
            "[Page 9]\n1.3 Circuit Breakers & Bulkheads: Isolating failing downstream dependencies prevents cascading timeouts."
        ),
        summary="Covers Raft consensus, CAP theorem trade-offs, and circuit-breaker fault isolation.",
        key_topics=[
            "Raft Consensus & Leader Election",
            "CAP Theorem & Partition Tolerance",
            "Circuit Breakers & Bulkhead Isolation",
            "Idempotency & Retries",
        ],
        target_type="batch",
        assigned_batches=["2026 CS-A", "2026 CS-B"],
        assigned_class="Computer Science",
        assigned_student_ids=[],
        created_by="Dr. Marcus Vance",
        owner_id="admin-01",
        uploaded_at="Oct 18, 2026",
    )
    db.add(pdf)
    db.flush()

    saved_questions = [
        ("pq-804-1", 1, "How does Raft prevent split-vote stalemates during leader election?", "Raft Consensus & Leader Election", "Easy"),
        ("pq-804-2", 2, "When a network partition occurs, explain why CP systems reject writes on the minority side.", "CAP Theorem & Partition Tolerance", "Medium"),
        ("pq-804-3", 3, "How do circuit breakers and bulkheads stop cascading thread-pool exhaustion?", "Circuit Breakers & Bulkhead Isolation", "Medium"),
        ("pq-804-4", 4, "Why must retry-enabled payment endpoints enforce idempotency keys at the storage boundary?", "Idempotency & Retries", "Hard"),
        ("pq-804-5", 5, "Compare Raft log commitment guarantees against eventual-consistency quorum reads.", "Raft Consensus & Leader Election", "Hard"),
    ]
    for q_id, num, q_text, topic, diff in saved_questions:
        db.add(
            PdfQuestion(
                id=q_id,
                pdf_id=pdf.id,
                question_number=num,
                question_text=q_text,
                topic=topic,
                difficulty=diff,
                context_snippet=f"CS804 — {topic}",
            )
        )

    session = InterviewSession(
        id="sess-seed-104",
        student_id="std-104",
        pdf_id=pdf.id,
        pdf_title=pdf.title,
        pdf_subject="Computer Science",
        track="technical",
        status="completed",
        questions=[
            {
                "id": "pq-804-1",
                "questionNumber": 1,
                "questionText": saved_questions[0][2],
                "topic": saved_questions[0][3],
                "difficulty": "Easy",
                "studentAnswer": "Raft assigns randomized election timeouts per follower so one node requests votes first.",
                "score": 86,
                "feedback": "Accurate explanation of randomized election timers.",
            }
        ],
        coaching_report={
            "readinessLevel": "Placement Ready",
            "executiveSummary": "Strong conceptual grasp of consensus protocols and fault isolation.",
            "strengths": ["Clear explanation of leader election timers"],
            "gaps": ["Include explicit Quorum intersection proof"],
            "nextSteps": ["Practice idempotency boundary scenarios"],
            "isAiGenerated": False,
        },
        overall_score=84,
        technical_score=85,
        delivery_score=80,
        started_at="Oct 20, 2026",
    )
    db.add(session)

    db.add(
        Assessment(
            id="asmt-seed-104",
            student_id="std-104",
            session_id=session.id,
            student_name="Vedant Lohiya",
            roll_number="CS26A104",
            department="Computer Science",
            batch_name="2026 CS-A",
            project_title=pdf.title,
            assessment_type="PDF Viva",
            completion_date="Oct 20, 2026",
            score=84,
            code_understanding=85,
            speaking_delivery=80,
            review_status="Faculty Reviewed",
            faculty_notes="Good understanding of distributed consensus timers.",
            reviewed_by="Dr. Marcus Vance",
            question_summary=saved_questions[0][2],
            student_response_snippet="Raft assigns randomized election timeouts per follower...",
            ai_evaluation_summary="Accurate explanation of leader election timers.",
        )
    )

    db.add(
        ExamPaper(
            id="paper-cs804-mid",
            name="Distributed Systems Mid-Term Assessment",
            subject="Computer Science",
            batch_name="2026 CS-A",
            assigned_batches=["2026 CS-A", "2026 CS-B"],
            assigned_student_ids=[],
            total_marks=50,
            duration_minutes=45,
            exam_date="Nov 10, 2026",
            start_time="10:00 AM",
            end_time="10:45 AM",
            status="published",
            questions=[
                {
                    "id": "ex-q1",
                    "type": "mcq",
                    "prompt": "Which property guarantees all replicas apply committed log entries in identical order?",
                    "options": ["State Machine Safety", "Gossip Relaxation", "Eventual Read Skew", "Dirty Caching"],
                    "correctOptionIndex": 0,
                    "marks": 10,
                },
                {
                    "id": "ex-q2",
                    "type": "short",
                    "prompt": "Explain why circuit breakers transition to Half-Open state before closing.",
                    "marks": 40,
                },
            ],
            created_date="Oct 19, 2026",
            created_by="Dr. Marcus Vance",
            results_released=False,
            instructions=["Do not switch browser tabs during the timed session."],
        )
    )

    db.add(
        FeedbackComment(
            id="fb-seed-1",
            student_id="std-104",
            author_id="admin-01",
            author_name="Dr. Marcus Vance",
            author_role="admin",
            assessment_id="asmt-seed-104",
            subject_title="CS804 Pre-Viva Feedback",
            comment_text="Strong breakdown of election timeouts; quantify split-brain prevention next.",
        )
    )

    db.add(
        Notification(
            id="notif-seed-1",
            user_id="std-104",
            title="New Viva Material Assigned",
            message="CS804 Distributed Systems study guide and 5 viva questions are ready in Interview Prep.",
            category="academic",
            is_read=False,
            link_page="interview-prep",
        )
    )

    db.add(
        AuditLog(
            id="audit-seed-1",
            actor_user_id="admin-01",
            actor_role="admin",
            actor_name="Dr. Marcus Vance",
            action="seed_initialized",
            target="platform",
            details="Initialized Codexa academic cohorts, baseline students, and CS804 curriculum.",
        )
    )

    db.commit()
