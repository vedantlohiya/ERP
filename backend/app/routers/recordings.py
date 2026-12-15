import json
import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.security import ensure_student_self_or_staff, get_current_user, require_roles
from app.database import get_db
from app.models.academic import InterviewSession, Recording
from app.models.user import User
from app.routers.mappers import recording_to_out, record_audit_log
from app.schemas.recording import RecordingOut
from app.services.storage_service import (
    delete_stored_file,
    resolve_recording_path,
    validate_and_save_recording,
)

router = APIRouter(prefix="/api/v1/recordings", tags=["recordings"])


@router.post("/upload", response_model=RecordingOut, status_code=status.HTTP_201_CREATED)
async def upload_recording(
    file: UploadFile = File(...),
    sessionId: str | None = Form(default=None),
    durationSeconds: int = Form(default=0),
    questionMarkersJson: str = Form(default="[]"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student", "admin", "faculty")),
) -> RecordingOut:
    if sessionId:
        session = db.query(InterviewSession).filter(InterviewSession.id == sessionId).first()
        if not session:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview session not found.")
        ensure_student_self_or_staff(session.student_id, current_user)

    raw = await file.read()
    try:
        stored_filename, clean_ct, size_bytes = validate_and_save_recording(
            raw_bytes=raw,
            original_name=file.filename or "viva_recording.webm",
            content_type=file.content_type or "video/webm",
        )
        markers = json.loads(questionMarkersJson) if questionMarkersJson else []
        if not isinstance(markers, list):
            raise ValueError("Question markers must be a JSON list.")
    except (ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    rec = Recording(
        id=f"rec-{uuid.uuid4().hex[:10]}",
        owner_user_id=current_user.id,
        session_id=sessionId,
        original_filename=(file.filename or "viva_recording.webm")[:255],
        stored_filename=stored_filename,
        content_type=clean_ct,
        file_size_bytes=size_bytes,
        duration_seconds=max(0, durationSeconds),
        question_markers=markers,
    )
    db.add(rec)
    record_audit_log(db, current_user, "recording_uploaded", rec.original_filename, f"{size_bytes} bytes")
    db.commit()
    db.refresh(rec)
    return RecordingOut(**recording_to_out(rec))


@router.get("", response_model=list[RecordingOut])
def list_recordings(
    session_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[RecordingOut]:
    q = db.query(Recording)
    if current_user.role == "student":
        q = q.filter(Recording.owner_user_id == current_user.id)
    if session_id:
        q = q.filter(Recording.session_id == session_id)
    rows = q.order_by(Recording.created_at.desc()).limit(50).all()
    return [RecordingOut(**recording_to_out(r)) for r in rows]


@router.get("/{recording_id}/stream")
def stream_recording(
    recording_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FileResponse:
    """Authorized WebM playback endpoint; students cannot stream peers' recordings."""
    rec = db.query(Recording).filter(Recording.id == recording_id).first()
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recording not found.")
    ensure_student_self_or_staff(rec.owner_user_id, current_user)

    try:
        path = resolve_recording_path(rec.stored_filename)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recording binary missing.") from exc

    return FileResponse(path=path, media_type=rec.content_type, filename=rec.original_filename)


@router.delete("/{recording_id}")
def delete_recording(
    recording_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    rec = db.query(Recording).filter(Recording.id == recording_id).first()
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recording not found.")
    ensure_student_self_or_staff(rec.owner_user_id, current_user)

    delete_stored_file(rec.stored_filename, "recordings")
    db.delete(rec)
    record_audit_log(db, current_user, "recording_deleted", rec.id, rec.original_filename)
    db.commit()
    return {"deleted": True, "id": recording_id}
