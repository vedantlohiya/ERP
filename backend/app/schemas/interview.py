from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

from app.schemas.knowledge import InterviewQuestionItemSchema


class SpeechTelemetryInput(BaseModel):
    hasSpeechData: bool = False
    spokenWordCount: Optional[int] = Field(default=None, ge=0)
    durationSeconds: Optional[int] = Field(default=None, ge=0)


class InterviewStartRequest(BaseModel):
    pdfId: str
    track: Literal["technical", "hr", "subject"] = "technical"
    subjectTopic: Optional[str] = Field(default=None, max_length=255)


class InterviewFollowUpRequest(BaseModel):
    pdfId: str
    questionText: str = Field(..., min_length=3, max_length=2000)
    topic: str = Field(default="Core Architecture", max_length=255)
    studentAnswer: str = Field(..., min_length=1, max_length=5000)
    track: Literal["technical", "hr", "subject"] = "technical"


class InterviewReportRequest(BaseModel):
    pdfId: str
    pdfTitle: Optional[str] = None
    track: Literal["technical", "hr", "subject"] = "technical"
    questions: list[InterviewQuestionItemSchema] = Field(..., min_length=1, max_length=10)
    speechMetrics: Optional[SpeechTelemetryInput] = None


class InterviewSessionOut(BaseModel):
    id: str
    pdfDocumentId: Optional[str] = None
    pdfTitle: str
    pdfSubject: str
    track: str
    studentId: str
    studentName: str
    studentRoll: str
    studentBatch: str
    startedAt: str
    completedAt: str
    status: str
    questions: list[dict[str, Any]]
    coachingReport: dict[str, Any]
    overallScore: int
    technicalScore: int
    deliveryScore: int
