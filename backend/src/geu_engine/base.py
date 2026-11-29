"""The fixed engine interface. Every implementation (mock, Gemini, later others) satisfies this.

Methods are synchronous on purpose: grading runs in a background worker, never on a request path.
"""

from typing import Protocol

from geu_contracts.engine import AnswerImage, PageImage, QuestionGrade, QuestionScheme, Region


class GradingEngine(Protocol):
    name: str

    def locate(self, pages: list[PageImage], questions: list[QuestionScheme]) -> list[Region]:
        """Find the answer region(s) for each question across the pages. Questions not found are
        simply absent from the result; the pipeline falls back to whole pages for them."""
        ...

    def grade(self, answers: list[AnswerImage], scheme: list[QuestionScheme]) -> list[QuestionGrade]:
        """Grade every question in `scheme`, one QuestionGrade each, marks within [0, max_marks],
        each with an evidence quote taken from the student's own answer."""
        ...


class EngineError(RuntimeError):
    """Raised when the model call fails after retries; the submission is marked failed."""
