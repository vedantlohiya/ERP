from typing import Optional
from pydantic import BaseModel, Field


class FeedbackCreateRequest(BaseModel):
    studentId: str = Field(..., min_length=2, max_length=64)
    assessmentId: Optional[str] = Field(default=None, max_length=64)
    subjectTitle: str = Field(..., min_length=2, max_length=255)
    commentText: str = Field(..., min_length=2, max_length=4000)


class FeedbackOut(BaseModel):
    id: str
    studentId: str
    authorId: str
    authorName: str
    authorRole: str
    assessmentId: Optional[str] = None
    subjectTitle: str
    commentText: str
    createdAt: str


class NotificationOut(BaseModel):
    id: str
    userId: str
    title: str
    message: str
    category: str
    isRead: bool
    linkPage: Optional[str] = None
    createdAt: str


class UnreadCountOut(BaseModel):
    unreadCount: int
