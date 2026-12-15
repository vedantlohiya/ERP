from pathlib import Path
import re
import uuid

from app.core.config import settings

ALLOWED_WEBM_CONTENT_TYPES = {
    "video/webm",
    "audio/webm",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "audio/webm;codecs=opus",
}
WEBM_EBML_MAGIC = b"\x1a\x45\xdf\xa3"


def sanitize_filename(original_name: str, expected_ext: str) -> str:
    stem = Path(original_name or "file").stem
    safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "_", stem).strip("_")[:48] or "file"
    return f"{safe_stem}_{uuid.uuid4().hex[:12]}{expected_ext}"


def validate_and_save_pdf(raw_bytes: bytes, original_name: str) -> tuple[str, int, str]:
    """Validate PDF header/size and persist under uploads/pdfs."""
    max_bytes = settings.MAX_PDF_SIZE_MB * 1024 * 1024
    if not raw_bytes:
        raise ValueError("Uploaded PDF file is empty.")
    if len(raw_bytes) > max_bytes:
        raise ValueError(f"PDF exceeds maximum allowed size of {settings.MAX_PDF_SIZE_MB} MB.")
    if not original_name.lower().endswith(".pdf"):
        raise ValueError("Only .pdf files are supported.")
    if not raw_bytes[:5].startswith(b"%PDF-"):
        raise ValueError("Invalid PDF signature.")

    pdf_dir = settings.upload_root / "pdfs"
    pdf_dir.mkdir(parents=True, exist_ok=True)
    stored_filename = sanitize_filename(original_name, ".pdf")
    target = (pdf_dir / stored_filename).resolve()
    if pdf_dir.resolve() not in target.parents:
        raise ValueError("Unsafe file path.")

    target.write_bytes(raw_bytes)
    size_mb = max(0.1, round(len(raw_bytes) / (1024 * 1024), 1))
    return str(Path("pdfs") / stored_filename), len(raw_bytes), f"{size_mb:.1f} MB"


def validate_and_save_recording(
    raw_bytes: bytes, original_name: str, content_type: str
) -> tuple[str, str, int]:
    """Validate WebM recording extension, MIME, EBML header, and max size."""
    max_bytes = settings.MAX_RECORDING_SIZE_MB * 1024 * 1024
    if not raw_bytes:
        raise ValueError("Uploaded recording is empty.")
    if len(raw_bytes) > max_bytes:
        raise ValueError(f"Recording exceeds maximum allowed size of {settings.MAX_RECORDING_SIZE_MB} MB.")

    normalized_ct = (content_type or "").split(";")[0].strip().lower()
    if normalized_ct not in {"video/webm", "audio/webm"} and (content_type or "").lower() not in ALLOWED_WEBM_CONTENT_TYPES:
        raise ValueError("Only WebM audio/video recordings are permitted.")

    if original_name and not original_name.lower().endswith(".webm"):
        raise ValueError("Recording filename must end with .webm.")

    if len(raw_bytes) < 4 or raw_bytes[:4] != WEBM_EBML_MAGIC:
        raise ValueError("Invalid WebM container header.")

    rec_dir = settings.upload_root / "recordings"
    rec_dir.mkdir(parents=True, exist_ok=True)
    stored_filename = sanitize_filename(original_name or "viva_recording.webm", ".webm")
    target = (rec_dir / stored_filename).resolve()
    if rec_dir.resolve() not in target.parents:
        raise ValueError("Unsafe recording file path.")

    target.write_bytes(raw_bytes)
    return stored_filename, normalized_ct, len(raw_bytes)


def resolve_recording_path(stored_filename: str) -> Path:
    rec_dir = (settings.upload_root / "recordings").resolve()
    candidate = (rec_dir / stored_filename).resolve()
    if rec_dir not in candidate.parents or not candidate.is_file():
        raise FileNotFoundError("Recording file not found on storage volume.")
    return candidate


def delete_stored_file(relative_or_name: str | None, subfolder: str) -> None:
    if not relative_or_name:
        return
    base_dir = (settings.upload_root / subfolder).resolve()
    name = Path(relative_or_name).name
    target = (base_dir / name).resolve()
    if base_dir in target.parents and target.is_file():
        try:
            target.unlink()
        except OSError:
            pass
