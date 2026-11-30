"""Seam 1a: backbone -> evaluation engine (M2).

Fixed, model-agnostic interface. Two steps:
  1. locate:  page images + question ids -> a region (page + box) for each answer
  2. grade:   answer images + marking scheme -> one structured grade per question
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


class GradeMode(StrEnum):
    """How the engine sees each answer. CROP is the default; WHOLE_PAGE is the ablation baseline."""

    CROP = "crop"
    WHOLE_PAGE = "whole_page"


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
    key_points_drafted: bool = Field(
        False, description="key points were drafted by AI and not yet edited or confirmed by the teacher")
    partial_marks: bool = True
    ignore: list[str] = Field(default_factory=list, description="e.g. 'spelling', 'handwriting'")
    strictness: float = Field(0.5, ge=0, le=1, description="0 lenient .. 1 strict")
    topics: list[str] = Field(default_factory=list, description="syllabus topics, for weak-topic records")
    test_cases: list[CodeTestCase] = Field(default_factory=list, description="only for code questions")


class PageImage(BaseModel):
    """One rendered page of a submission. `data` is PNG bytes."""

    page_number: int = Field(ge=1)
    width: int
    height: int
    data: bytes = Field(repr=False)


class Box(BaseModel):
    """Pixel box on a page: left, top, right, bottom."""

    x0: int
    y0: int
    x1: int
    y1: int


class Region(BaseModel):
    """Where (part of) one question's answer sits. An answer spanning pages has several regions."""

    question_id: str
    page_number: int = Field(ge=1)
    box: Box


class AnswerImage(BaseModel):
    """What the grader is shown for one question: crops (CROP mode) or full pages (WHOLE_PAGE)."""

    question_id: str
    images: list[bytes] = Field(repr=False)
    pages: list[int]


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
    answer_found: bool = True
    transcription: str = Field("", description="the student's answer as read; used by integrity + studies")
    flags: list[str] = Field(default_factory=list, description="e.g. 'marks_clamped', 'not_located'")
    verification: VerificationResult | None = None


class GradeResult(BaseModel):
    engine: str = Field(description="which implementation produced this, e.g. 'gemini:<model>'")
    mode: GradeMode
    regions: list[Region]
    grades: list[QuestionGrade]
