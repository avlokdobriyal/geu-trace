"""Seam 1b: apps -> RAG services (Priyanshi): cited agent answers, question generation, AI viva.

Rule: the model only interprets the question into an intent; numbers are computed by code; every
answer carries at least one citation with a timestamp.
"""

from datetime import datetime

from pydantic import BaseModel, Field


class Citation(BaseModel):
    source: str = Field(description="e.g. 'erp:attendance', 'notice:<id>', 'syllabus:<course>'")
    record_id: str | None = None
    fetched_at: datetime = Field(description="when this record was last synced")
    excerpt: str | None = None


class AgentQuery(BaseModel):
    student_id: str
    question: str


class AgentAnswer(BaseModel):
    answer: str
    citations: list[Citation] = Field(min_length=1)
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
