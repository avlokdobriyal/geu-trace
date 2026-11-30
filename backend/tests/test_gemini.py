"""GeminiEngine against a fake client: request shape, parsing, retries. No network, no key."""

import json
from types import SimpleNamespace

import pytest
from google.genai import errors

from geu_contracts.engine import AnswerImage, GradeMode, QuestionScheme
from geu_engine import gemini
from geu_engine.base import EngineError
from geu_engine.gemini import GeminiEngine


@pytest.fixture(autouse=True)
def fresh_cooldowns():
    gemini._cooldown_until.clear()
    yield
    gemini._cooldown_until.clear()
from geu_engine.images import render_pdf
from geu_engine.runner import run

SCHEME = [QuestionScheme(question_id="Q1", question_text="Define deadlock.", max_marks=5,
                         key_points=["circular wait"]),
          QuestionScheme(question_id="Q2", question_text="Explain paging.", max_marks=3)]


class FakeModels:
    def __init__(self, replies):
        self.replies = list(replies)
        self.calls = []

    def generate_content(self, *, model, contents, config):
        self.calls.append(SimpleNamespace(model=model, contents=contents, config=config))
        r = self.replies.pop(0)
        if isinstance(r, Exception):
            raise r
        return SimpleNamespace(parsed=None, text=json.dumps(r))


def engine(replies, chain=("test-flash",)):
    models = FakeModels(replies)
    e = GeminiEngine(api_key="", models=list(chain), client=SimpleNamespace(models=models), backoff_s=0)
    return e, models


def api_error(code):
    cls = errors.ClientError if code < 500 else errors.ServerError
    return cls(code, {"error": {"code": code, "message": "x", "status": "x"}})


LOCATED = {"answers": [{"question_id": "Q1", "page": 1, "box_2d": [50, 50, 400, 950]},
                       {"question_id": "Q2", "page": 1, "box_2d": [450, 50, 900, 950]},
                       {"question_id": "Q2", "page": 7, "box_2d": [0, 0, 100, 100]},   # no such page
                       {"question_id": "Q1", "page": 1, "box_2d": [10, 10, 10, 11]}]}  # degenerate
GRADED = {"grades": [
    {"question_id": "Q1", "answer_found": True, "transcription": "a deadlock is a cycle of waiting",
     "evidence_quote": "a cycle of waiting", "marks": 4, "justification": "j", "confidence": 0.8},
    {"question_id": "Q2", "answer_found": True, "transcription": "paging uses frames",
     "evidence_quote": "uses frames", "marks": 7, "justification": "too generous", "confidence": 1.4},
]}


def test_full_run_two_calls(pdf_bytes):
    e, models = engine([LOCATED, GRADED])
    result = run(e, render_pdf(pdf_bytes), SCHEME, GradeMode.CROP)
    assert len(models.calls) == 2
    assert all(c.config.temperature == 0 and c.config.response_mime_type == "application/json"
               for c in models.calls)
    assert len(result.regions) == 2  # bad page and degenerate box dropped
    q1, q2 = result.grades
    assert q1.marks == 4 and q1.max_marks == 5 and q1.flags == []
    assert q2.marks == 3 and "marks_clamped" in q2.flags and q2.confidence == 1.0
    assert result.engine == "gemini:test-flash"


def test_grade_prompt_contains_scheme_and_images():
    e, models = engine([GRADED])
    e.grade([AnswerImage(question_id="Q1", images=[b"png1"], pages=[1]),
             AnswerImage(question_id="Q2", images=[b"png2", b"png3"], pages=[1, 2])], SCHEME)
    contents = models.calls[0].contents
    text = "\n".join(c for c in contents if isinstance(c, str))
    assert "Define deadlock." in text and "circular wait" in text and "max 5 marks" in text
    assert sum(1 for c in contents if not isinstance(c, str)) == 3


def test_overloaded_model_is_retried_once_then_succeeds():
    e, models = engine([api_error(503), GRADED], chain=["a", "b"])
    assert len(e.grade([], SCHEME)) == 2
    assert [c.model for c in models.calls] == ["a", "a"] and e.name == "gemini:a"


def test_overloaded_twice_falls_back_to_next_model():
    e, models = engine([api_error(503), api_error(503), GRADED], chain=["a", "b"])
    e.grade([], SCHEME)
    assert [c.model for c in models.calls] == ["a", "a", "b"] and e.name == "gemini:b"


def test_gateway_timeout_is_not_retried():
    e, models = engine([api_error(504), GRADED], chain=["a", "b"])
    e.grade([], SCHEME)
    assert [c.model for c in models.calls] == ["a", "b"]


def test_failed_model_is_tried_last_by_later_submissions():
    e1, _ = engine([api_error(504), GRADED], chain=["a", "b"])
    e1.grade([], SCHEME)
    e2, models = engine([GRADED], chain=["a", "b"])  # a fresh engine, as for the next submission
    e2.grade([], SCHEME)
    assert [c.model for c in models.calls] == ["b"]


def test_recovered_model_leaves_cooldown():
    gemini._cooldown_until["a"] = float("inf")
    e, models = engine([api_error(429), GRADED], chain=["a", "b"])  # b fails, a answers
    e.grade([], SCHEME)
    assert [c.model for c in models.calls] == ["b", "a"] and "a" not in gemini._cooldown_until


def test_quota_exhausted_skips_straight_to_next_model():
    e, models = engine([api_error(429), GRADED], chain=["a", "b"])
    e.grade([], SCHEME)
    assert [c.model for c in models.calls] == ["a", "b"]


def test_name_records_every_model_used(pdf_bytes):
    e, _ = engine([LOCATED, api_error(429), GRADED], chain=["a", "b"])
    result = run(e, render_pdf(pdf_bytes), SCHEME, GradeMode.CROP)
    assert result.engine == "gemini:a+b"


def test_gives_up_when_every_model_fails():
    e, _ = engine([api_error(429), api_error(503), api_error(503)], chain=["a", "b"])
    with pytest.raises(EngineError, match="a: 429, b: 503, b: 503"):
        e.grade([], SCHEME)


def test_retired_model_is_skipped_not_fatal():
    e, models = engine([api_error(404), GRADED], chain=["retired", "b"])
    e.grade([], SCHEME)
    assert [c.model for c in models.calls] == ["retired", "b"]


def test_bad_request_is_not_retried_or_fallen_back():
    e, models = engine([api_error(400), GRADED], chain=["a", "b"])
    with pytest.raises(EngineError):
        e.grade([], SCHEME)
    assert len(models.calls) == 1


def test_schema_mismatch_raises():
    e, _ = engine([{"something": "else"}])
    with pytest.raises(EngineError, match="schema"):
        e.grade([], SCHEME)


def test_missing_key_or_model():
    with pytest.raises(EngineError):
        GeminiEngine(api_key="", models="m")
    with pytest.raises(EngineError):
        GeminiEngine(api_key="k", models=["", " "])
