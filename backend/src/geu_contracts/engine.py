"""Seam 1a: backbone -> evaluation engine (M2).

Fixed, model-agnostic interface: page images + marking scheme in, per-question structured grade out.
Every grade must carry an evidence quote from the student's own answer (the Trace principle).
"""

from enum import StrEnum

from pydantic import BaseModel, Field


class AnswerKind(StrEnum):
    TEXT = "text"
    MATHS = "maths"
    DIAGRAM = "diagram"
    CODE_C = "code_c"
    CODE_CPP = "code_cpp"


class CodeTestCase(BaseModel):
    stdin: str = ""
    expected_stdout: str


class QuestionScheme(BaseModel):
    """The teacher's marking scheme for one question."""

    question_id: str
    question_text: str
    max_marks: float = Field(gt=0)
    kind: AnswerKind = AnswerKind.TEXT
    key_points: list[str] = Field(default_factory=list, description="model answer / key points")
    partial_marks: bool = True
    ignore: list[str] = Field(default_factory=list, description="e.g. 'spelling', 'handwriting'")
    strictness: float = Field(0.5, ge=0, le=1, description="0 lenient .. 1 strict")
    topics: list[str] = Field(default_factory=list, description="syllabus topics, for weak-topic records")
    test_cases: list[CodeTestCase] = Field(default_factory=list, description="only for code questions")


class PageRef(BaseModel):
    """One page image of the submitted PDF, already rendered and stored in object storage."""

    page_number: int = Field(ge=1)
    uri: str = Field(description="object-storage URI, e.g. s3://submissions/<id>/p1.png")


class GradeRequest(BaseModel):
    submission_id: str
    pages: list[PageRef] = Field(min_length=1)
    scheme: list[QuestionScheme] = Field(min_length=1)


class VerificationResult(BaseModel):
    """Outcome of a real check that backs a mark: symbolic maths or sandboxed code run."""

    method: str = Field(description="'symbolic' | 'sandbox'")
    passed: bool
    detail: str = ""


class QuestionGrade(BaseModel):
    question_id: str
    marks: float = Field(ge=0)
    max_marks: float = Field(gt=0)
    justification: str
    evidence_quote: str = Field(description="verbatim text from the student's own answer")
    evidence_page: int | None = None
    confidence: float = Field(ge=0, le=1)
    verification: VerificationResult | None = None


class GradeResult(BaseModel):
    submission_id: str
    engine: str = Field(description="which implementation produced this, e.g. 'vlm:qwen2-vl'")
    grades: list[QuestionGrade]
