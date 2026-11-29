"""Runs one submission through an engine: locate answers -> crop -> grade -> validate.

All checks that must hold no matter which model is underneath live here, not in the engines:
one grade per question, marks clamped to [0, max], non-empty evidence, unknown ids dropped.
"""

from geu_contracts.engine import (
    AnswerImage,
    GradeMode,
    GradeResult,
    PageImage,
    QuestionGrade,
    QuestionScheme,
    Region,
)
from geu_engine.base import GradingEngine
from geu_engine.images import crop


def _norm(s: str) -> str:
    return " ".join(s.lower().split())


def build_answers(pages: list[PageImage], regions: list[Region], scheme: list[QuestionScheme],
                  mode: GradeMode) -> tuple[list[AnswerImage], set[str]]:
    """Return what the grader sees per question, plus the ids that could not be located."""
    by_page = {p.page_number: p for p in pages}
    answers, not_located = [], set()
    for q in scheme:
        mine = sorted((r for r in regions if r.question_id == q.question_id and r.page_number in by_page),
                      key=lambda r: (r.page_number, r.box.y0))
        if mode is GradeMode.CROP and mine:
            answers.append(AnswerImage(question_id=q.question_id,
                                       images=[crop(by_page[r.page_number], r.box) for r in mine],
                                       pages=[r.page_number for r in mine]))
            continue
        if mode is GradeMode.CROP:
            not_located.add(q.question_id)
        # WHOLE_PAGE mode, or CROP fallback: show the pages the answer was seen on, else all pages.
        page_nums = sorted({r.page_number for r in mine}) or sorted(by_page)
        answers.append(AnswerImage(question_id=q.question_id,
                                   images=[by_page[n].data for n in page_nums], pages=page_nums))
    return answers, not_located


def validate(grades: list[QuestionGrade], scheme: list[QuestionScheme],
             not_located: set[str]) -> list[QuestionGrade]:
    """Exactly one grade per scheme question, in scheme order, with marks inside [0, max]."""
    first = {}
    for g in grades:
        first.setdefault(g.question_id, g)  # ignore duplicates and keep the first
    out = []
    for q in scheme:
        g = first.get(q.question_id)
        if g is None:
            g = QuestionGrade(question_id=q.question_id, marks=0, max_marks=q.max_marks,
                              justification="The grader returned no result for this question.",
                              evidence_quote="", confidence=0, answer_found=False,
                              flags=["missing_from_model"])
        g = g.model_copy(update={"max_marks": q.max_marks})
        flags = list(g.flags)
        if g.marks > q.max_marks:
            flags.append("marks_clamped")
            g = g.model_copy(update={"marks": q.max_marks})
        if not g.evidence_quote.strip() and g.answer_found:
            flags.append("no_evidence")
            g = g.model_copy(update={"confidence": min(g.confidence, 0.3)})
        elif g.transcription.strip() and _norm(g.evidence_quote) not in _norm(g.transcription):
            # The quote must come from what the model read; otherwise the evidence is not traceable.
            flags.append("evidence_not_in_answer")
            g = g.model_copy(update={"confidence": min(g.confidence, 0.3)})
        if q.question_id in not_located:
            flags.append("not_located")
        out.append(g.model_copy(update={"flags": flags}))
    return out


def run(engine: GradingEngine, pages: list[PageImage], scheme: list[QuestionScheme],
        mode: GradeMode = GradeMode.CROP) -> GradeResult:
    known = {q.question_id for q in scheme}
    regions = []
    if mode is GradeMode.CROP:
        regions = [r for r in engine.locate(pages, scheme) if r.question_id in known]
    answers, not_located = build_answers(pages, regions, scheme, mode)
    grades = validate(engine.grade(answers, scheme), scheme, not_located)
    return GradeResult(engine=engine.name, mode=mode, regions=regions, grades=grades)
