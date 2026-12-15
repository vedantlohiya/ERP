from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class BatchOut(BaseModel):
    id: str
    name: str
    department: str
    totalStudents: int
    completedAssessments: int
    averageReadiness: int
    needsPracticeCount: int


class BatchCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=64)
    department: str = Field(..., min_length=2, max_length=120)


class AssessmentOut(BaseModel):
    id: str
    studentId: str
    studentName: str
    rollNumber: str
    department: str
    batch: str
    projectTitle: str
    type: str
    completionDate: str
    score: int
    codeUnderstanding: int
    speakingDelivery: int
    reviewStatus: str
    facultyNotes: Optional[str] = None
    reviewedBy: Optional[str] = None
    questionSummary: str
    studentResponseSnippet: str
    aiEvaluationSummary: str


class AssessmentReviewUpdate(BaseModel):
    reviewStatus: Literal["Pending Review", "Faculty Reviewed"] = "Faculty Reviewed"
    facultyNotes: Optional[str] = Field(default=None, max_length=4000)


class ExamPaperIn(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., min_length=2, max_length=255)
    subject: str = Field(..., min_length=2, max_length=120)
    batch: str = Field(default="2026 CS-A", max_length=64)
    assignedBatches: list[str] = Field(default_factory=list)
    assignedStudentIds: list[str] = Field(default_factory=list)
    totalMarks: int = Field(default=50, ge=1, le=500)
    durationMinutes: int = Field(default=60, ge=5, le=300)
    examDate: str = Field(default="TBD", max_length=64)
    startTime: str = Field(default="10:00 AM", max_length=32)
    endTime: str = Field(default="11:00 AM", max_length=32)
    status: Literal["draft", "scheduled", "published", "completed"] = "draft"
    questions: list[dict[str, Any]] = Field(default_factory=list)
    resultsReleased: bool = False
    instructions: list[str] = Field(default_factory=list)


class ExamPaperOut(ExamPaperIn):
    id: str
    createdDate: str
    createdBy: str


class ExamSubmissionIn(BaseModel):
    paperId: str
    timeSpentSeconds: int = Field(default=0, ge=0)
    proctorAlerts: list[dict[str, Any]] = Field(default_factory=list)
    answers: list[dict[str, Any]] = Field(default_factory=list)
    facultyNotes: Optional[str] = None


class ExamSubmissionEvaluate(BaseModel):
    finalScore: int = Field(..., ge=0, le=500)
    facultyNotes: Optional[str] = Field(default=None, max_length=4000)


class ExamSubmissionOut(BaseModel):
    id: str
    paperId: str
    studentId: str
    studentName: str
    rollNumber: str
    batch: str
    submittedAt: str
    timeSpentSeconds: int
    autoScore: int
    manualMarksOverride: Optional[int] = None
    finalScore: int
    totalMarks: int
    status: str
    proctorAlerts: list[dict[str, Any]]
    answers: list[dict[str, Any]]
    facultyNotes: Optional[str] = None
    evaluatedBy: Optional[str] = None
    evaluationDate: Optional[str] = None


class AuditLogOut(BaseModel):
    id: str
    timestamp: str
    actorRole: str
    actorName: str
    action: str
    target: str
    details: str
