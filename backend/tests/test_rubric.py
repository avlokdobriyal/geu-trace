"""M1: key points are drafted for questions the teacher left blank, once, at creation."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from geu_api import db
from geu_api.main import create_app
from geu_contracts.engine import QuestionScheme
from geu_engine.base import EngineError
from geu_engine.mock import MockEngine
from geu_rag.rubric import draft_missing_key_points
from tests.conftest import fake_drafter

FAC = {"X-User-Id": "fac-demo"}
C1 = {"X-User-Id": "stu-c1"}


def body(*schemes):
    return {"title": "Quiz", "course_code": "TPH-101",
            "targets": [{"programme": "B.Tech (CSE)", "semester": 7, "section": "C1"}],
            "deadline": (datetime.now(UTC) + timedelta(days=1)).isoformat(), "scheme": list(schemes)}


def app_with(tmp_path, drafter):
    sessions = db.make_sessionmaker(f"sqlite:///{tmp_path / 'r.db'}")
    return TestClient(create_app(sessions=sessions, engine_factory=MockEngine, data_dir=tmp_path,
                                 drafter_factory=drafter))


def test_only_blank_questions_are_drafted_in_one_call():
    calls = []
    scheme = [QuestionScheme(question_id="Q1", question_text="Define deadlock.", max_marks=2,
                             key_points=["circular wait"]),
              QuestionScheme(question_id="Q2", question_text="Skier speed?", max_marks=5)]
    out = draft_missing_key_points(scheme, fake_drafter(["energy conserved (5 marks)"], calls)())
    assert len(calls) == 1 and "Q2" in calls[0] and "Q1 (" not in calls[0]
    assert out[0].key_points == ["circular wait"] and not out[0].key_points_drafted
    assert out[1].key_points == ["energy conserved (5 marks)"] and out[1].key_points_drafted


def test_no_call_when_every_question_has_key_points():
    calls = []
    scheme = [QuestionScheme(question_id="Q1", question_text="x", max_marks=1, key_points=["y"])]
    assert draft_missing_key_points(scheme, fake_drafter(calls=calls)()) == scheme and calls == []


def test_create_drafts_blank_points_and_teacher_cannot_fake_the_flag(tmp_path):
    client = app_with(tmp_path, fake_drafter(["drafted (5 marks)"]))
    r = client.post("/assignments", headers=FAC, json=body(
        {"question_id": "Q1", "question_text": "Skier speed?", "max_marks": 5},
        {"question_id": "Q2", "question_text": "Define X.", "max_marks": 2, "key_points": ["mine"],
         "key_points_drafted": True}))
    assert r.status_code == 201, r.text
    q1, q2 = r.json()["scheme"]
    assert q1["key_points"] == ["drafted (5 marks)"] and q1["key_points_drafted"] is True
    assert q2["key_points"] == ["mine"] and q2["key_points_drafted"] is False


def test_drafting_failure_still_creates_the_assignment(tmp_path):
    def broken():
        def call_json(contents, schema):
            raise EngineError("all Gemini models unavailable")
        return call_json
    client = app_with(tmp_path, broken)
    r = client.post("/assignments", headers=FAC,
                    json=body({"question_id": "Q1", "question_text": "Skier speed?", "max_marks": 5}))
    assert r.status_code == 201
    assert r.json()["scheme"][0]["key_points"] == []


def test_students_never_see_key_points(tmp_path):
    client = app_with(tmp_path, fake_drafter())
    aid = client.post("/assignments", headers=FAC, json=body(
        {"question_id": "Q1", "question_text": "Q", "max_marks": 5, "key_points": ["the answer"]})).json()["assignment_id"]
    for r in (client.get(f"/assignments/{aid}", headers=C1).json(), client.get("/assignments", headers=C1).json()[0]):
        assert r["scheme"][0]["key_points"] == [] and r["scheme"][0]["question_text"] == "Q"
    assert client.get(f"/assignments/{aid}", headers=FAC).json()["scheme"][0]["key_points"] == ["the answer"]


@pytest.mark.parametrize("headers,status", [(C1, 403), (FAC, 200)])
def test_teacher_edit_confirms_points(tmp_path, headers, status):
    client = app_with(tmp_path, fake_drafter(["drafted (5 marks)"]))
    aid = client.post("/assignments", headers=FAC, json=body(
        {"question_id": "Q1", "question_text": "Q", "max_marks": 5})).json()["assignment_id"]
    r = client.put(f"/assignments/{aid}/questions/Q1/key-points", headers=headers,
                   json={"key_points": ["  edited (5 marks) ", ""]})
    assert r.status_code == status
    if status == 200:
        q = client.get(f"/assignments/{aid}", headers=FAC).json()["scheme"][0]
        assert q["key_points"] == ["edited (5 marks)"] and q["key_points_drafted"] is False
        assert client.put(f"/assignments/{aid}/questions/Q9/key-points", headers=FAC,
                          json={"key_points": ["x"]}).status_code == 404
