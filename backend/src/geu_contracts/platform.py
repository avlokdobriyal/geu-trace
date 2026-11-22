"""Seams 2 and 3: the backbone (Yug) — identity, assignments, submissions, the review gate.

Grades live in exactly one of three states. Only APPROVED grades are ever visible to a student.
"""

from datetime import datetime
from enum import StrEnum

from pydantic import AwareDatetime, BaseModel, Field

from geu_contracts.engine import QuestionGrade, QuestionScheme


class Role(StrEnum):
    STUDENT = "student"
    FACULTY = "faculty"


class Section(BaseModel):
    """Targeting unit from the ERP identity, e.g. B.Tech CSE, sem 7, section C1."""

    programme: str
    semester: int = Field(ge=1, le=10)
    section: str


class Identity(BaseModel):
    """Who someone is, derived from their own ERP login. Never holds credentials."""

    user_id: str
    name: str
    role: Role
    sections: list[Section] = Field(description="student: their one section; faculty: sections taught")


class AssignmentCreate(BaseModel):
    title: str
    course_code: str
    targets: list[Section] = Field(min_length=1)
    deadline: AwareDatetime = Field(description="must include a timezone, e.g. +05:30")
    scheme: list[QuestionScheme] = Field(min_length=1)


class Assignment(AssignmentCreate):
    assignment_id: str
    created_by: str


class Submission(BaseModel):
    submission_id: str
    assignment_id: str
    student_id: str
    submitted_at: datetime
    page_uris: list[str]


class GradeStatus(StrEnum):
    PENDING_REVIEW = "pending_review"
    APPROVED = "approved"


class Override(BaseModel):
    """Logged every time a teacher changes an engine mark. These are the evaluation ground truth."""

    question_id: str
    engine_marks: float
    teacher_marks: float
    teacher_id: str
    reason: str | None = None
    at: datetime


class QuestionGradeRecord(BaseModel):
    """What the engine writes and the agent / analytics read (seam 2)."""

    submission_id: str
    student_id: str
    assignment_id: str
    status: GradeStatus
    engine: str
    grade: QuestionGrade
    topics: list[str] = Field(default_factory=list)


class ReviewEdit(BaseModel):
    question_id: str
    marks: float = Field(ge=0)
    reason: str | None = None


class ReviewDecision(BaseModel):
    """Teacher approves a submission's grades, optionally editing some marks first."""

    edits: list[ReviewEdit] = Field(default_factory=list)
