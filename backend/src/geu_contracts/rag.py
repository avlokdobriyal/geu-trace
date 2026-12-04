"""Seam 1b: apps -> RAG services (Priyanshi): cited agent answers, question generation, AI viva.

Rule: the model only interprets the question into an intent; numbers are computed by code; every
answer carries at least one citation with a timestamp.
"""

from datetime import date, datetime

from pydantic import BaseModel, Field


class Citation(BaseModel):
    source: str = Field(description="e.g. 'erp:attendance', 'notice:<id>', 'syllabus:<course>'")
    record_id: str | None = None
    fetched_at: datetime = Field(description="when this record was last synced")
    excerpt: str | None = None


# ---- records the phone already fetched from the ERP (never credentials) ---------------------------

class SubjectAttendance(BaseModel):
    code: str
    name: str
    attended: int = Field(ge=0)
    total: int = Field(ge=0)


class TimetableDay(BaseModel):
    day: str = Field(description="Monday ... Sunday")
    subjects: list[str] = Field(description="subject codes or names, one per period (repeats allowed)")


class Holiday(BaseModel):
    name: str
    start: date
    end: date


class SemesterResult(BaseModel):
    semester: int
    sgpa: float | None = None
    marks: str | None = None
    result: str | None = None


class SubjectMarks(BaseModel):
    semester: int
    code: str = ""
    subject: str
    marks: float | None = None
    max_marks: float | None = None


class ExamSlot(BaseModel):
    code: str
    name: str
    exam_date: date
    timing: str = ""
    room: str = ""


class FeeStatus(BaseModel):
    """The student's fee balance as the ERP shows it (read only; GEU Trace never takes payments)."""

    balance: float
    total_due: float
    received: float
    fine: float = 0
    scholarship: float = Field(0, description="what scholarships and concessions covered")
    due_date: date | None = None


class QAContext(BaseModel):
    today: date
    attendance: list[SubjectAttendance] = Field(default_factory=list)
    timetable: list[TimetableDay] = Field(default_factory=list)
    holidays: list[Holiday] = Field(default_factory=list)
    results: list[SemesterResult] = Field(default_factory=list)
    marks: list[SubjectMarks] = Field(default_factory=list)
    exams: list[ExamSlot] = Field(default_factory=list)
    fees: FeeStatus | None = None
    fetched_at: dict[str, datetime] = Field(
        default_factory=dict, description="per source ('attendance', 'timetable', ...) when it was synced")


class AgentQuery(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    context: QAContext


class AgentAnswer(BaseModel):
    answer: str
    intent: str = Field(description="what the question was understood as; shown so the student can check")
    citations: list[Citation] = Field(default_factory=list)
    conflicts: list[Citation] = Field(
        default_factory=list, description="sources that disagree; shown, never silently dropped"
    )


class GenerateQuestionsRequest(BaseModel):
    course_code: str
    topics: list[str] = Field(min_length=1)
    count: int = Field(5, ge=1, le=50)
    bloom_level: str = Field("apply", description="remember|understand|apply|analyse|evaluate|create")


class GeneratedQuestion(BaseModel):
    question_text: str
    max_marks: float
    key_points: list[str]
    topics: list[str]
    bloom_level: str
    grounded_in: list[Citation] = Field(min_length=1)


class VivaStartRequest(BaseModel):
    submission_id: str
    question_id: str


class VivaQuestion(BaseModel):
    viva_id: str
    prompt: str
    based_on_evidence: str = Field(description="the student's own line the viva question probes")
