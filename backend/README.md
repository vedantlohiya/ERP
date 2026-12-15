# Codexa Backend (FastAPI + SQLAlchemy + Alembic)

Production-ready Python backend for the Codexa College ERP & Placement Readiness platform.
All backend code, migrations, configuration, and tests reside strictly inside `backend/`.

## Folder Structure

```text
backend/
  app/
    core/        # Pydantic settings, structured logging, JWT/bcrypt RBAC, rate limiting
    models/      # SQLAlchemy 2.0 relational models
    schemas/     # Pydantic v2 request/response schemas
    routers/     # FastAPI v1 & health endpoints
    services/    # pypdf extraction, WebM/PDF upload validation, Gemini integration, Compass
    database.py  # Engine & session lifecycle
    main.py      # FastAPI entry point, middleware, centralized error handlers
  migrations/    # Alembic migration environment & initial schema revision
  tests/         # Pytest suite (health, auth/RBAC, PDF/interview/recording workflows)
  uploads/       # Local storage for dev uploads (configure persistent volume or object store in prod)
  alembic.ini
  requirements.txt
  .env.example
```

## Local Setup (Windows PowerShell)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` and set a strong `JWT_SECRET_KEY` (32+ chars) and optional `GEMINI_API_KEY`.

### Database Migrations & Run Server

```powershell
cd backend
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Health check URLs:
- `http://localhost:8000/health`
- `http://localhost:8000/api/v1/health`

Demo seeded credentials (when `SEED_DEMO_DATA=true`):
- **Admin**: `marcus.vance@apex-tech.edu` / `faculty2026`
- **Student**: `vedant.lohiya@student.edu` / `student2026`

## Run Automated Tests

```powershell
cd backend
pytest -v
```

## Render Deployment Instructions

1. Create a **Render PostgreSQL** database and copy its `DATABASE_URL`.
2. Create a **Render Web Service** with **Root Directory** set to `backend`.
3. **Build Command**:
   ```bash
   pip install -r requirements.txt && alembic upgrade head
   ```
4. **Start Command**:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```
5. Required **Environment Variables**:
   - `ENVIRONMENT=production`
   - `DATABASE_URL=<Render PostgreSQL Internal/External URL>`
   - `JWT_SECRET_KEY=<generate a 64-char random secret>`
   - `GEMINI_API_KEY=<server-side Google Gemini API key>`
   - `CORS_ORIGINS=https://codexa-82p1.vercel.app`
   - `UPLOAD_DIR=/var/data/codexa_uploads` (attach a **Render Persistent Disk** mounted at `/var/data/codexa_uploads`, or replace `storage_service.py` with S3/R2 bucket storage so uploaded PDFs and `.webm` recordings survive container restarts)
   - `SEED_DEMO_DATA=false` (set `true` only for initial staging bootstrap)
