from io import BytesIO
from pypdf import PdfWriter

from tests.conftest import login_token


def _make_sample_pdf_bytes() -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    buf = BytesIO()
    writer.write(buf)
    return buf.getvalue()


def test_pdf_upload_saved_questions_reused_and_interview_evaluated(client, monkeypatch):
    admin_token = login_token(client, "marcus.vance@apex-tech.edu", "faculty2026")
    student_token = login_token(client, "vedant.lohiya@student.edu", "student2026")

    # Mock Gemini text call so test is 100% deterministic offline
    monkeypatch.setattr("app.services.gemini_service._call_gemini_text", lambda *_args, **_kwargs: None)

    pdf_bytes = _make_sample_pdf_bytes()
    upload_res = client.post(
        "/api/v1/pdfs/upload",
        headers={"Authorization": f"Bearer {admin_token}"},
        files={"file": ("operating_systems.pdf", pdf_bytes, "application/pdf")},
        data={
            "title": "Operating Systems Deadlocks",
            "subject": "Computer Science",
            "targetType": "batch",
            "assignedBatchesJson": '["2026 CS-A"]',
            "assignedClass": "Computer Science",
            "assignedStudentIdsJson": "[]",
            "autoGenerateQuestions": "true",
        },
    )
    assert upload_res.status_code == 201, upload_res.text
    uploaded_pdf = upload_res.json()
    assert len(uploaded_pdf["interviewQuestions"]) == 5

    # Student starts interview -> reuses saved 5 questions
    start_res = client.post(
        "/api/v1/interviews/start",
        headers={"Authorization": f"Bearer {student_token}"},
        json={"pdfId": uploaded_pdf["id"], "track": "technical"},
    )
    assert start_res.status_code == 200
    assert start_res.json()["reusedSavedQuestions"] is True
    questions = start_res.json()["questions"]
    assert len(questions) == 5

    # Answer questions & evaluate
    for q in questions:
        q["studentAnswer"] = "Mutual exclusion, hold and wait, no preemption, and circular wait must hold simultaneously."

    eval_res = client.post(
        "/api/v1/interviews/evaluate",
        headers={"Authorization": f"Bearer {student_token}"},
        json={"pdfId": uploaded_pdf["id"], "track": "technical", "questions": questions},
    )
    assert eval_res.status_code == 201
    assert eval_res.json()["overallScore"] > 0

    # Compass reflects student metrics
    compass_res = client.get("/api/v1/students/compass", headers={"Authorization": f"Bearer {student_token}"})
    assert compass_res.status_code == 200
    assert len(compass_res.json()["competencies"]) == 3


def test_recording_upload_validation_and_ownership_isolation(client):
    vedant_token = login_token(client, "vedant.lohiya@student.edu", "student2026")
    priya_token = login_token(client, "priya.shah@student.edu", "student2026")
    admin_token = login_token(client, "marcus.vance@apex-tech.edu", "faculty2026")

    # Reject forged non-WebM bytes even with .webm name
    bad_res = client.post(
        "/api/v1/recordings/upload",
        headers={"Authorization": f"Bearer {vedant_token}"},
        files={"file": ("fake.webm", b"NOT_WEBM_DATA", "video/webm")},
        data={"durationSeconds": "10", "questionMarkersJson": "[]"},
    )
    assert bad_res.status_code == 400

    # Valid WebM EBML magic bytes accepted
    valid_webm = b"\x1a\x45\xdf\xa3" + b"\x00" * 64
    ok_res = client.post(
        "/api/v1/recordings/upload",
        headers={"Authorization": f"Bearer {vedant_token}"},
        files={"file": ("viva.webm", valid_webm, "video/webm")},
        data={"durationSeconds": "42", "questionMarkersJson": '[{"questionNumber": 1, "timestampSeconds": 0}]'},
    )
    assert ok_res.status_code == 201, ok_res.text
    rec_id = ok_res.json()["id"]

    # Owner and admin can stream; peer student Priya receives 403
    assert client.get(f"/api/v1/recordings/{rec_id}/stream", headers={"Authorization": f"Bearer {vedant_token}"}).status_code == 200
    assert client.get(f"/api/v1/recordings/{rec_id}/stream", headers={"Authorization": f"Bearer {admin_token}"}).status_code == 200
    assert client.get(f"/api/v1/recordings/{rec_id}/stream", headers={"Authorization": f"Bearer {priya_token}"}).status_code == 403


def test_notifications_and_feedback_flow(client):
    admin_token = login_token(client, "marcus.vance@apex-tech.edu", "faculty2026")
    student_token = login_token(client, "vedant.lohiya@student.edu", "student2026")

    fb_res = client.post(
        "/api/v1/feedback",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "studentId": "std-104",
            "subjectTitle": "Consensus Viva Note",
            "commentText": "Great clarity on election timers.",
        },
    )
    assert fb_res.status_code == 201

    unread_res = client.get("/api/v1/notifications/unread-count", headers={"Authorization": f"Bearer {student_token}"})
    assert unread_res.status_code == 200
    assert unread_res.json()["unreadCount"] >= 2

    read_all = client.post("/api/v1/notifications/read-all", headers={"Authorization": f"Bearer {student_token}"})
    assert read_all.status_code == 200

    after_res = client.get("/api/v1/notifications/unread-count", headers={"Authorization": f"Bearer {student_token}"})
    assert after_res.json()["unreadCount"] == 0


def test_exam_workflow_auto_grading_duplicate_guard_and_evaluation(client):
    admin_token = login_token(client, "marcus.vance@apex-tech.edu", "faculty2026")
    student_token = login_token(client, "vedant.lohiya@student.edu", "student2026")

    # Student fetches assigned exams; MCQ correctOptionIndex must be stripped
    exams_res = client.get("/api/v1/students/exams", headers={"Authorization": f"Bearer {student_token}"})
    assert exams_res.status_code == 200
    papers = exams_res.json()["papers"]
    assert len(papers) >= 1
    paper = next(p for p in papers if p["id"] == "paper-cs804-mid")
    assert "correctOptionIndex" not in paper["questions"][0]

    # Submit exam -> auto score = 10 for answering index 0
    sub_res = client.post(
        "/api/v1/students/exams/submit",
        headers={"Authorization": f"Bearer {student_token}"},
        json={
            "paperId": paper["id"],
            "timeSpentSeconds": 600,
            "proctorAlerts": [],
            "answers": [
                {"questionId": "ex-q1", "selectedOptionIndex": 0},
                {"questionId": "ex-q2", "textAnswer": "Half-open probes recovery before closing."},
            ],
        },
    )
    assert sub_res.status_code == 201
    submission = sub_res.json()
    assert submission["autoScore"] == 10

    # Duplicate submission blocked with 409
    dup_res = client.post(
        "/api/v1/students/exams/submit",
        headers={"Authorization": f"Bearer {student_token}"},
        json={"paperId": paper["id"], "timeSpentSeconds": 10, "proctorAlerts": [], "answers": []},
    )
    assert dup_res.status_code == 409

    # Admin evaluates submission
    eval_res = client.patch(
        f"/api/v1/admin/submissions/{submission['id']}",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"finalScore": 44, "facultyNotes": "Well-structured half-open explanation."},
    )
    assert eval_res.status_code == 200
    assert eval_res.json()["finalScore"] == 44
    assert eval_res.json()["status"] == "evaluated"


def test_cross_student_pdf_and_session_isolation_and_mocked_gemini(client, monkeypatch):
    admin_token = login_token(client, "marcus.vance@apex-tech.edu", "faculty2026")
    vedant_token = login_token(client, "vedant.lohiya@student.edu", "student2026")
    rohan_token = login_token(client, "rohan.mehta@student.edu", "student2026")

    # Mock Gemini returning structured JSON for 5 questions + report
    def fake_gemini(prompt: str, response_mime_type=None):
        if "designing a 5-question oral viva" in prompt:
            return (
                '[{"questionNumber":1,"questionText":"Q1?","topic":"Locks","difficulty":"Easy","contextSnippet":"p1"},'
                '{"questionNumber":2,"questionText":"Q2?","topic":"MVCC","difficulty":"Medium","contextSnippet":"p2"},'
                '{"questionNumber":3,"questionText":"Q3?","topic":"WAL","difficulty":"Medium","contextSnippet":"p3"},'
                '{"questionNumber":4,"questionText":"Q4?","topic":"Sharding","difficulty":"Hard","contextSnippet":"p4"},'
                '{"questionNumber":5,"questionText":"Q5?","topic":"Quorum","difficulty":"Hard","contextSnippet":"p5"}]'
            )
        if "Evaluate this academic oral viva" in prompt:
            return (
                '{"overallScore":88,"technicalScore":90,"deliveryScore":84,'
                '"readinessLevel":"Placement Ready","executiveSummary":"Strong answers.",'
                '"strengths":["Precise WAL tradeoffs"],"gaps":["Clarify quorum intersection"],'
                '"nextSteps":["Review Jepsen partitions"],'
                '"perQuestion":[{"questionNumber":1,"score":88,"feedback":"Accurate","modelAnswer":"Use WAL + MVCC."}]}'
            )
        return "Mocked grounded response."

    monkeypatch.setattr("app.services.gemini_service._call_gemini_text", fake_gemini)

    # Upload PDF assigned ONLY to std-104 (Vedant), NOT std-115 (Rohan)
    pdf_res = client.post(
        "/api/v1/pdfs/upload",
        headers={"Authorization": f"Bearer {admin_token}"},
        files={"file": ("dbms_internals.pdf", _make_sample_pdf_bytes(), "application/pdf")},
        data={
            "title": "DBMS Storage Internals",
            "subject": "Database Systems",
            "targetType": "student",
            "assignedBatchesJson": "[]",
            "assignedClass": "Database Systems",
            "assignedStudentIdsJson": '["std-104"]',
            "autoGenerateQuestions": "true",
        },
    )
    assert pdf_res.status_code == 201
    restricted_pdf = pdf_res.json()
    assert [q["topic"] for q in restricted_pdf["interviewQuestions"]] == ["Locks", "MVCC", "WAL", "Sharding", "Quorum"]

    # Peer student Rohan gets 403 when querying Vedant's restricted PDF
    forbidden_ask = client.post(
        "/api/v1/knowledge/ask",
        headers={"Authorization": f"Bearer {rohan_token}"},
        json={"documentId": restricted_pdf["id"], "query": "Explain WAL", "mode": "qa"},
    )
    assert forbidden_ask.status_code == 403

    # Vedant queries Knowledge Hub & checks admin analytics/reports/audit logs
    ok_ask = client.post(
        "/api/v1/knowledge/ask",
        headers={"Authorization": f"Bearer {vedant_token}"},
        json={"documentId": restricted_pdf["id"], "query": "Explain WAL", "mode": "qa"},
    )
    assert ok_ask.status_code == 200
    assert ok_ask.json()["isAiGenerated"] is True

    # Peer student Rohan only sees his own interview sessions (0), not Vedant's
    rohan_sessions = client.get("/api/v1/interviews/sessions", headers={"Authorization": f"Bearer {rohan_token}"})
    assert rohan_sessions.status_code == 200
    assert all(s["studentId"] == "std-115" for s in rohan_sessions.json())

    # Admin compass, cohort brief, reports, paginated students, and audit logs
    assert client.get("/api/v1/admin/students?page=1&page_size=2&search=Vedant", headers={"Authorization": f"Bearer {admin_token}"}).json()["total"] == 1
    assert client.get("/api/v1/admin/compass?batch=2026%20CS-A", headers={"Authorization": f"Bearer {admin_token}"}).status_code == 200
    assert client.post("/api/v1/admin/compass/brief", headers={"Authorization": f"Bearer {admin_token}"}, json={"batch": "All"}).status_code == 200
    assert client.get("/api/v1/admin/reports", headers={"Authorization": f"Bearer {admin_token}"}).status_code == 200
    assert len(client.get("/api/v1/admin/audit-logs", headers={"Authorization": f"Bearer {admin_token}"}).json()) >= 1
