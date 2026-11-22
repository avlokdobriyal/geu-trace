"""Deterministic stand-in engine so the backbone, apps and review screen can be built today."""

import hashlib

from geu_contracts.engine import GradeRequest, GradeResult, QuestionGrade


def _stable_fraction(*parts: str) -> float:
    digest = hashlib.sha256("|".join(parts).encode()).digest()
    return digest[0] / 255


class MockEngine:
    name = "mock"

    async def grade(self, request: GradeRequest) -> GradeResult:
        grades = []
        for q in request.scheme:
            f = _stable_fraction(request.submission_id, q.question_id)
            marks = round(q.max_marks * (0.4 + 0.6 * f) * 2) / 2  # nearest half mark
            grades.append(
                QuestionGrade(
                    question_id=q.question_id,
                    marks=min(marks, q.max_marks),
                    max_marks=q.max_marks,
                    justification="[mock] covers some key points; placeholder until a real engine runs",
                    evidence_quote=f"[mock evidence for {q.question_id}]",
                    evidence_page=request.pages[0].page_number,
                    confidence=round(0.3 + 0.7 * f, 2),
                )
            )
        return GradeResult(submission_id=request.submission_id, engine=self.name, grades=grades)
