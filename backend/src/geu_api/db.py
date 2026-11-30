"""SQLite persistence (Phase I). One file, no server; swap the URL for PostgreSQL later."""

import os
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import JSON, DateTime, Float, ForeignKey, String, Text, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

DATA_DIR = Path(os.getenv("GEU_DATA_DIR", Path(__file__).resolve().parents[2] / "data"))


def now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class Assignment(Base):
    __tablename__ = "assignments"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    title: Mapped[str]
    course_code: Mapped[str]
    created_by: Mapped[str]
    deadline: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    targets: Mapped[list] = mapped_column(JSON)   # list[Section]
    scheme: Mapped[list] = mapped_column(JSON)    # list[QuestionScheme]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Submission(Base):
    __tablename__ = "submissions"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    assignment_id: Mapped[str] = mapped_column(ForeignKey("assignments.id"))
    student_id: Mapped[str]
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    # received -> grading -> graded | failed
    status: Mapped[str] = mapped_column(String, default="received")
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    page_count: Mapped[int] = mapped_column(default=0)
    engine: Mapped[str | None] = mapped_column(String, nullable=True)
    mode: Mapped[str | None] = mapped_column(String, nullable=True)
    regions: Mapped[list] = mapped_column(JSON, default=list)  # list[Region]


class Grade(Base):
    __tablename__ = "grades"
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    submission_id: Mapped[str] = mapped_column(ForeignKey("submissions.id"), index=True)
    question_id: Mapped[str]
    status: Mapped[str] = mapped_column(String, default="pending_review")  # | approved
    marks: Mapped[float] = mapped_column(Float)
    engine_marks: Mapped[float] = mapped_column(Float)  # what the engine said, never edited
    max_marks: Mapped[float] = mapped_column(Float)
    confidence: Mapped[float] = mapped_column(Float)
    data: Mapped[dict] = mapped_column(JSON)  # the full QuestionGrade as returned by the engine
    approved_by: Mapped[str | None] = mapped_column(String, nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Override(Base):
    """Every teacher change to an engine mark. The evaluation ground truth."""
    __tablename__ = "overrides"
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    submission_id: Mapped[str] = mapped_column(ForeignKey("submissions.id"))
    question_id: Mapped[str]
    engine_marks: Mapped[float] = mapped_column(Float)
    teacher_marks: Mapped[float] = mapped_column(Float)
    teacher_id: Mapped[str]
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class AppUser(Base):
    """A GEU Trace account. Students are created from their ERP identity on first sign-in."""
    __tablename__ = "users"
    user_id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str]
    role: Mapped[str]
    sections: Mapped[list] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class AppSession(Base):
    __tablename__ = "app_sessions"
    token: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.user_id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


def make_sessionmaker(url: str | None = None) -> sessionmaker:
    if url is None:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        url = f"sqlite:///{DATA_DIR / 'geu_trace.db'}"
    engine = create_engine(url, connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    return sessionmaker(engine, expire_on_commit=False)
