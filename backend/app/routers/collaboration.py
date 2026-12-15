import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.security import ensure_student_self_or_staff, get_current_user
from app.database import get_db
from app.models.academic import FeedbackComment, Notification
from app.models.user import User
from app.routers.mappers import create_notification, feedback_to_out, notification_to_out, record_audit_log
from app.schemas.collaboration import FeedbackCreateRequest, FeedbackOut, NotificationOut, UnreadCountOut

router = APIRouter(prefix="/api/v1", tags=["collaboration"])


@router.get("/feedback", response_model=list[FeedbackOut])
def list_feedback(
    student_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[FeedbackOut]:
    target_student_id = current_user.id if current_user.role == "student" else student_id
    q = db.query(FeedbackComment)
    if target_student_id:
        ensure_student_self_or_staff(target_student_id, current_user)
        q = q.filter(FeedbackComment.student_id == target_student_id)
    rows = q.order_by(FeedbackComment.created_at.desc()).limit(100).all()
    return [FeedbackOut(**feedback_to_out(f)) for f in rows]


@router.post("/feedback", response_model=FeedbackOut, status_code=status.HTTP_201_CREATED)
def create_feedback(
    payload: FeedbackCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FeedbackOut:
    """Create academic feedback on a student's assessment/project; scoped cleanly by RBAC."""
    ensure_student_self_or_staff(payload.studentId, current_user)
    student = db.query(User).filter(User.id == payload.studentId, User.role == "student").first()
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    fb = FeedbackComment(
        id=f"fb-{uuid.uuid4().hex[:10]}",
        student_id=student.id,
        author_id=current_user.id,
        author_name=current_user.name,
        author_role=current_user.role,
        assessment_id=payload.assessmentId,
        subject_title=payload.subjectTitle.strip(),
        comment_text=payload.commentText.strip(),
    )
    db.add(fb)

    if current_user.id != student.id:
        create_notification(
            db,
            student.id,
            "New Faculty Feedback",
            f"{current_user.name} added feedback on '{fb.subject_title}'.",
            category="feedback",
            link_page="performance",
        )
    record_audit_log(db, current_user, "feedback_posted", student.name, fb.subject_title)
    db.commit()
    db.refresh(fb)
    return FeedbackOut(**feedback_to_out(fb))


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    unread_only: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[NotificationOut]:
    q = db.query(Notification).filter(Notification.user_id == current_user.id)
    if unread_only:
        q = q.filter(Notification.is_read.is_(False))
    rows = q.order_by(Notification.created_at.desc()).limit(50).all()
    return [NotificationOut(**notification_to_out(n)) for n in rows]


@router.get("/notifications/unread-count", response_model=UnreadCountOut)
def get_unread_count(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UnreadCountOut:
    count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .count()
    )
    return UnreadCountOut(unreadCount=count)


@router.patch("/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> NotificationOut:
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notif or notif.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return NotificationOut(**notification_to_out(notif))


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    updated = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .update({"is_read": True})
    )
    db.commit()
    return {"markedRead": updated}
