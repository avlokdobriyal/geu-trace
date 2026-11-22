"""The fixed engine interface. Every implementation (mock, VLM, pipeline) satisfies this."""

from typing import Protocol

from geu_contracts.engine import GradeRequest, GradeResult


class GradingEngine(Protocol):
    name: str

    async def grade(self, request: GradeRequest) -> GradeResult:
        """Grade every question in the scheme. Must return one QuestionGrade per question, each with
        a non-empty evidence_quote taken from the student's own answer, and marks <= max_marks."""
        ...
