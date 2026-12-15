from typing import Any
from pydantic import BaseModel


class RecordingOut(BaseModel):
    id: str
    ownerUserId: str
    sessionId: str | None = None
    originalFilename: str
    contentType: str
    fileSizeBytes: int
    durationSeconds: int
    questionMarkers: list[dict[str, Any]]
    playbackUrl: str
    createdAt: str
