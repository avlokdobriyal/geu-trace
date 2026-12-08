"""Seams 2 and 3: the backbone — identity, assignments, submissions, the teacher review gate.

Grades live in one of two states. Only APPROVED grades are ever visible to a student.
"""

from datetime import datetime
from enum import StrEnum

from pydantic import AwareDatetime, BaseModel, Field

from geu_contracts.engine import QuestionGrade, QuestionScheme, Region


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
    title: str = Field(min_length=1)
    course_code: str = Field(min_length=1)
    targets: list[Section] = Field(min_length=1)
    deadline: AwareDatetime = Field(description="must include a timezone, e.g. +05:30")
    scheme: list[QuestionScheme] = Field(min_length=1)


class Assignment(AssignmentCreate):
    assignment_id: str
    created_by: str


class SubmissionStatus(StrEnum):
    RECEIVED = "received"
    GRADING = "grading"
    GRADED = "graded"
    FAILED = "failed"


class SubmissionOut(BaseModel):
    submission_id: str
    assignment_id: str
    student_id: str
    submitted_at: datetime
    status: SubmissionStatus
    error: str | None = None
    page_count: int = 0
    engine: str | None = None
    mode: str | None = None


class SubmissionSummary(SubmissionOut):
    """One row in an assignment's submission list."""

    student_name: str
    approved: bool = Field(description="every question approved by the teacher")
    total_marks: float | None = Field(None, description="hidden from students until approved")
    max_marks: float | None = None


class SubmissionDetail(SubmissionOut):
    """Teacher view: where each answer was found, for drawing boxes on the page images."""

    regions: list[Region] = Field(default_factory=list)
    # Width and height in pixels of each stored page, in page order. Region boxes are in these pixels.
    # Clients must scale boxes with these, not with the size an image library reports after loading:
    # expo-image on Android downsamples large pages and reports the smaller size.
    page_sizes: list[tuple[int, int]] = Field(default_factory=list)


class GradeStatus(StrEnum):
    PENDING_REVIEW = "pending_review"
    APPROVED = "approved"


class QuestionGradeRecord(BaseModel):
    """What the engine writes and the agent / analytics read (seam 2)."""

    submission_id: str
    student_id: str
    assignment_id: str
    status: GradeStatus
    engine_marks: float = Field(description="the engine's original mark, kept even after teacher edits")
    grade: QuestionGrade
    topics: list[str] = Field(default_factory=list)


class SimilarQuestion(BaseModel):
    question_id: str
    score: float = Field(ge=0, le=1, description="share of the shorter answer's fingerprints found in the other")
    passages: list[str] = Field(description="longest identical word runs, for the teacher to check")


class SimilarityPair(BaseModel):
    """Two submissions whose answers are suspiciously similar. Evidence for the teacher, not a verdict."""

    submission_a: str
    student_a: str
    submission_b: str
    student_b: str
    score: float = Field(ge=0, le=1)
    level: str = Field(description="high | medium")
    identical_file: bool
    questions: list[SimilarQuestion]


class KeyPointsUpdate(BaseModel):
    """Teacher edits (or confirms, by sending them unchanged) a question's key points."""

    key_points: list[str] = Field(min_length=1)


class ReviewEdit(BaseModel):
    question_id: str
    marks: float = Field(ge=0)
    reason: str | None = None


class ReviewDecision(BaseModel):
    """Teacher approves a submission's grades, optionally editing some marks first."""

    edits: list[ReviewEdit] = Field(default_factory=list)
