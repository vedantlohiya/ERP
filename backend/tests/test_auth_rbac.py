from tests.conftest import login_token


def test_login_and_me_profile(client):
    token = login_token(client, "vedant.lohiya@student.edu", "student2026")
    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert res.json()["id"] == "std-104"
    assert res.json()["role"] == "student"


def test_invalid_login_rejected(client):
    res = client.post("/api/v1/auth/login", json={"identifier": "vedant.lohiya@student.edu", "password": "wrong"})
    assert res.status_code == 401


def test_student_cannot_access_admin_endpoints(client):
    student_token = login_token(client, "vedant.lohiya@student.edu", "student2026")
    headers = {"Authorization": f"Bearer {student_token}"}

    assert client.get("/api/v1/admin/students", headers=headers).status_code == 403
    assert client.get("/api/v1/admin/compass", headers=headers).status_code == 403
    assert client.get("/api/v1/admin/reports", headers=headers).status_code == 403


def test_student_registration_always_enforces_student_role(client):
    res = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Aarav Verma",
            "email": "aarav.verma@student.edu",
            "password": "StrongPassword123",
            "rollNumber": "CS26A199",
            "department": "Computer Science",
            "batch": "2026 CS-A",
        },
    )
    assert res.status_code == 201
    assert res.json()["user"]["role"] == "student"


def test_missing_or_malformed_token_rejected(client):
    assert client.get("/api/v1/auth/me").status_code == 401
    assert (
        client.get("/api/v1/auth/me", headers={"Authorization": "Bearer invalid.token.value"}).status_code
        == 401
    )


def test_cors_allows_configured_origin_and_blocks_unknown_origin(client):
    allowed = client.options(
        "/api/v1/auth/login",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked = client.options(
        "/api/v1/auth/login",
        headers={
            "Origin": "https://untrusted-site.example.com",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert blocked.headers.get("access-control-allow-origin") is None


def test_duplicate_email_registration_returns_conflict(client):
    res = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Duplicate User",
            "email": "vedant.lohiya@student.edu",
            "password": "StrongPassword123",
            "department": "Computer Science",
            "batch": "2026 CS-A",
        },
    )
    assert res.status_code == 409
