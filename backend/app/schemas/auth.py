from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=2, max_length=255, description="Email or student roll number")
    password: str = Field(..., min_length=4, max_length=128)


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    rollNumber: Optional[str] = Field(default=None, max_length=64)
    department: str = Field(default="Computer Science", max_length=120)
    batch: str = Field(default="2026 CS-A", max_length=64)
    # Public registration always enforces student role; elevated accounts are seeded/provisioned by admins.
    role: Literal["student"] = "student"


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    rollNumber: Optional[str] = None
    role: str
    department: str
    batch: str
    completedSessions: int
    codeUnderstandingScore: int
    speakingDeliveryScore: int
    readinessStatus: str
    lastActivity: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class StudentProfileUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    email: Optional[EmailStr] = None
