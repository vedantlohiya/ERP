from typing import Literal, Optional
from pydantic import BaseModel, Field


class InterviewQuestionItemSchema(BaseModel):
    id: str
    questionNumber: int = Field(..., ge=1)
    questionText: str = Field(..., min_length=3, max_length=2000)
    topic: str = Field(..., min_length=1, max_length=255)
    difficulty: Literal["Easy", "Medium", "Hard"] = "Medium"
    contextSnippet: Optional[str] = None
    studentAnswer: Optional[str] = None
    answeredAt: Optional[str] = None
    followUpQuestion: Optional[str] = None
    studentFollowUpAnswer: Optional[str] = None
    followUpAnsweredAt: Optional[str] = None
    score: Optional[int] = None
    feedback: Optional[str] = None
    modelAnswer: Optional[str] = None


class PdfDocumentOut(BaseModel):
    id: str
    title: str
    subject: str
    fileName: str
    fileSize: str
    pageCount: int
    uploadedAt: str
    status: str
    extractedText: str
    summary: str
    keyTopics: list[str]
    interviewQuestions: list[InterviewQuestionItemSchema] = Field(default_factory=list)
    targetType: Literal["batch", "class", "student"]
    assignedBatches: list[str]
    assignedClass: str
    assignedStudentIds: list[str]
    createdBy: str


class GeneratePdfQuestionsRequest(BaseModel):
    pdfId: Optional[str] = None
    pdfTitle: str = Field(..., min_length=2, max_length=255)
    subject: str = Field(default="Computer Science", max_length=120)
    extractedText: str = Field(..., min_length=10, max_length=50000)
    keyTopics: list[str] = Field(default_factory=list)


class UpdatePdfQuestionsRequest(BaseModel):
    questions: list[InterviewQuestionItemSchema] = Field(..., min_length=1, max_length=15)


class PdfAssignRequest(BaseModel):
    targetType: Literal["batch", "class", "student"] = "batch"
    assignedBatches: list[str] = Field(default_factory=list)
    assignedStudentIds: list[str] = Field(default_factory=list)


class KnowledgeAskRequest(BaseModel):
    documentId: str
    query: str = Field(..., min_length=2, max_length=1000)
    mode: Literal["qa", "explain", "summary", "locate", "quiz"] = "qa"


class KnowledgeCitationOut(BaseModel):
    documentId: str
    documentTitle: str
    sectionLabel: str
    snippet: str


class KnowledgePracticeQuestionOut(BaseModel):
    id: str
    question: str
    topic: str
    sectionLabel: str
    options: list[str]
    correctIndex: int
    explanation: str


class KnowledgeAskResponse(BaseModel):
    supported: bool
    answer: str
    citations: list[KnowledgeCitationOut] = Field(default_factory=list)
    practiceQuestions: list[KnowledgePracticeQuestionOut] = Field(default_factory=list)
    isAiGenerated: bool = False
