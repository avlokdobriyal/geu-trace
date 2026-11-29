"""Deterministic stand-in engine for tests and offline UI work. Never used for reported results."""

import hashlib

from geu_contracts.engine import AnswerImage, Box, PageImage, QuestionGrade, QuestionScheme, Region


def _stable_fraction(*parts: str) -> float:
    return hashlib.sha256("|".join(parts).encode()).digest()[0] / 255


class MockEngine:
    name = "mock"

    def locate(self, pages: list[PageImage], questions: list[QuestionScheme]) -> list[Region]:
        # Split the first page into equal horizontal bands, one per question.
        page = pages[0]
        band = page.height // len(questions)
        return [
            Region(question_id=q.question_id, page_number=page.page_number,
                   box=Box(x0=0, y0=i * band, x1=page.width, y1=(i + 1) * band))
            for i, q in enumerate(questions)
        ]

    def grade(self, answers: list[AnswerImage], scheme: list[QuestionScheme]) -> list[QuestionGrade]:
        seen = {a.question_id: a for a in answers}
        grades = []
        for q in scheme:
            a = seen.get(q.question_id)
            key = hashlib.sha256(b"".join(a.images) if a else b"").hexdigest()
            f = _stable_fraction(key, q.question_id)
            marks = min(q.max_marks, round(q.max_marks * (0.4 + 0.6 * f) * 2) / 2)
            grades.append(QuestionGrade(
                question_id=q.question_id, marks=marks, max_marks=q.max_marks,
                justification="[mock] placeholder grade", evidence_quote=f"[mock evidence {q.question_id}]",
                evidence_page=a.pages[0] if a else None, confidence=round(0.3 + 0.7 * f, 2),
                transcription=f"[mock transcription {q.question_id}]",
            ))
        return grades
