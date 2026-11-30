"""M1: draft key points (a marking scheme) for questions the teacher left without one.

Drafted once, when the assignment is created, and saved with the assignment, so every student's
script is graded against the same scheme. Drafted points are flagged until the teacher edits or
confirms them; the teacher still approves every mark (the hard gate is unchanged).
"""
from __future__ import annotations

import logging
from collections.abc import Callable

from pydantic import BaseModel

from geu_contracts.engine import QuestionScheme

log = logging.getLogger(__name__)

DRAFT_PROMPT = """You are helping a university teacher write the marking scheme for an assignment.
For each question below, write the key points a full-marks answer must contain.

Rules:
- 2 to 6 key points per question, each one a separate thing a grader can check on the script.
- Spread the marks: add the marks each point is worth in brackets at the end, e.g. "(1 mark)".
  The marks for a question must add up to its maximum.
- Where the question has a definite answer (a number, a formula, a result), include the correct final
  answer with units as one key point, and work it out carefully: you are the answer key.
- Use the question's own symbols and values. Do not add requirements the question does not ask for.
- Return exactly one entry per question id.

Questions:
{questions}"""


class _Drafted(BaseModel):
    question_id: str
    key_points: list[str]


class _DraftOut(BaseModel):
    questions: list[_Drafted]


CallJson = Callable[[list, type[BaseModel]], BaseModel]


def _describe(q: QuestionScheme) -> str:
    extra = f" Topics: {', '.join(q.topics)}." if q.topics else ""
    partial = "" if q.partial_marks else " All-or-nothing (no partial marks)."
    return f"- {q.question_id} ({q.max_marks:g} marks): {q.question_text}{extra}{partial}"


def draft_missing_key_points(scheme: list[QuestionScheme], call_json: CallJson) -> list[QuestionScheme]:
    """Fill in key points for questions that have none, in one model call. Questions the teacher
    already wrote key points for are left exactly as they are. Raises on model failure; the caller
    decides what to do (creating the assignment should not fail because of this)."""
    blank = [q for q in scheme if not q.key_points]
    if not blank:
        return scheme
    out = call_json([DRAFT_PROMPT.format(questions="\n".join(_describe(q) for q in blank))], _DraftOut)
    drafted = {d.question_id: [k.strip() for k in d.key_points if k.strip()]
               for d in out.questions if isinstance(d, _Drafted)}
    result = []
    for q in scheme:
        points = drafted.get(q.question_id) if not q.key_points else None
        if points:
            q = q.model_copy(update={"key_points": points, "key_points_drafted": True})
        elif not q.key_points:
            log.warning("no key points drafted for %s", q.question_id)
        result.append(q)
    return result
