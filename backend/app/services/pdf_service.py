from io import BytesIO
import re
from pypdf import PdfReader


def extract_pdf_content(raw_bytes: bytes, fallback_title: str = "Course Material") -> dict:
    """Validate and extract text, page count, summary, and key topics from PDF bytes."""
    if not raw_bytes or len(raw_bytes) < 5 or not raw_bytes[:5].startswith(b"%PDF-"):
        raise ValueError("Invalid PDF file signature.")

    reader = PdfReader(BytesIO(raw_bytes))
    page_count = max(1, len(reader.pages))
    page_texts: list[str] = []

    for index, page in enumerate(reader.pages[:30]):
        try:
            text = (page.extract_text() or "").strip()
        except Exception:
            text = ""
        if text:
            page_texts.append(f"[Page {index + 1}]\n{text}")

    combined = "\n\n".join(page_texts).strip()
    if not combined:
        combined = (
            f"Uploaded academic document: {fallback_title}. "
            "No selectable text layer detected; generated topics from document title."
        )

    cleaned = re.sub(r"\s+", " ", combined).strip()
    summary = cleaned[:420] + ("..." if len(cleaned) > 420 else "")
    key_topics = infer_topics_from_text(combined, fallback_title)

    return {
        "page_count": page_count,
        "extracted_text": combined[:45000],
        "summary": summary,
        "key_topics": key_topics,
    }


def infer_topics_from_text(text: str, fallback_title: str) -> list[str]:
    """Derive 3-5 structured syllabus topics using headings or frequent domain phrases."""
    candidates: list[str] = []
    for line in text.splitlines():
        trimmed = line.strip(" -:\t•")
        if 8 <= len(trimmed) <= 72 and not trimmed.startswith("[Page"):
            if re.match(r"^(\d+(\.\d+)*|MODULE\s+\d+|UNIT\s+\d+|Chapter\s+\d+)", trimmed, re.IGNORECASE):
                candidates.append(trimmed[:64])

    seen: set[str] = set()
    unique: list[str] = []
    for item in candidates:
        lowered = item.lower()
        if lowered not in seen:
            seen.add(lowered)
            unique.append(item)
        if len(unique) >= 5:
            break

    if len(unique) < 3:
        title_clean = re.sub(r"\.pdf$", "", fallback_title, flags=re.IGNORECASE).strip() or "Core Concepts"
        defaults = [
            f"{title_clean} Fundamentals",
            f"{title_clean} Architecture & Trade-offs",
            f"{title_clean} Edge Cases & Fault Handling",
            f"{title_clean} Performance Analysis",
        ]
        for d in defaults:
            if d.lower() not in seen:
                unique.append(d)
                seen.add(d.lower())
            if len(unique) >= 4:
                break

    return unique[:5]
