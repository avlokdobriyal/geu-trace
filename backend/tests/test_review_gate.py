"""End-to-end through the API with the mock engine: upload -> grade -> review gate -> release."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from geu_api import db
from geu_api.main import create_app
from geu_engine.mock import MockEngine
from tests.conftest import make_pdf

FAC = {"X-User-Id": "fac-demo"}
C1 = {"X-User-Id": "stu-c1"}
C1B = {"X-User-Id": "stu-c1b"}
C2 = {"X-User-Id": "stu-c2"}


@pytest.fixture
def env(tmp_path):
    sessions = db.make_sessionmaker(f"sqlite:///{tmp_path / 't.db'}")
    app = create_app(sessions=sessions, engine_factory=MockEngine, data_dir=tmp_path)
    return TestClient(app), sessions, tmp_path


def make_assignment(client, deadline=None):
    body = {
        "title": "OS Assignment 1",
        "course_code": "TCS-704",
        "targets": [{"programme": "BTech-CSE", "semester": 7, "section": "C1"}],
        "deadline": (deadline or datetime.now(UTC) + timedelta(days=3)).isoformat(),
        "scheme": [
            {"question_id": "Q1", "question_text": "Define deadlock.", "max_marks": 5,
             "key_points": ["circular wait"], "topics": ["deadlock"]},
            {"question_id": "Q2", "question_text": "Explain paging.", "max_marks": 5,
             "topics": ["memory management"]},
        ],
    }
    r = client.post("/assignments", json=body, headers=FAC)
    assert r.status_code == 201, r.text
    return r.json()["assignment_id"]


def upload(client, aid, headers=C1, data=None):
    return client.post(f"/assignments/{aid}/submissions", headers=headers,
                       files={"file": ("script.pdf", data or make_pdf(), "application/pdf")})


def test_only_targeted_section_sees_assignment(env):
    client, *_ = env
    make_assignment(client)
    assert len(client.get("/assignments", headers=C1).json()) == 1
    assert client.get("/assignments", headers=C2).json() == []


def test_students_cannot_create_assignments(env):
    client, *_ = env
    assert client.post("/assignments", json={}, headers=C1).status_code in (403, 422)


def test_duplicate_question_ids_rejected(env):
    client, *_ = env
    body = {"title": "t", "course_code": "c",
            "targets": [{"programme": "BTech-CSE", "semester": 7, "section": "C1"}],
            "deadline": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
            "scheme": [{"question_id": "Q1", "question_text": "a", "max_marks": 1},
                       {"question_id": "Q1", "question_text": "b", "max_marks": 1}]}
    assert client.post("/assignments", json=body, headers=FAC).status_code == 422


def test_hard_gate_and_override_logging(env):
    client, sessions, tmp = env
    aid = make_assignment(client)
    r = upload(client, aid)
    assert r.status_code == 202, r.text
    sid = r.json()["submission_id"]

    # graded in the background, but invisible to the student until approved
    assert client.get(f"/submissions/{sid}", headers=C1).json()["status"] == "graded"
    assert client.get("/students/me/grades", headers=C1).json() == []
    assert (tmp / "submissions" / sid / "pages" / "p1.png").exists()

    queue = client.get("/review/queue", headers=FAC).json()
    assert len(queue) == 2
    conf = [q["grade"]["confidence"] for q in queue]
    assert conf == sorted(conf)
    assert all(q["grade"]["evidence_quote"] for q in queue)

    detail = client.get(f"/submissions/{sid}", headers=FAC).json()
    assert {r["question_id"] for r in detail["regions"]} == {"Q1", "Q2"}

    engine_q1 = next(q for q in queue if q["grade"]["question_id"] == "Q1")["grade"]["marks"]
    teacher_q1 = 0.0 if engine_q1 > 0 else 1.0
    r = client.post(f"/review/{sid}/approve",
                    json={"edits": [{"question_id": "Q1", "marks": teacher_q1, "reason": "misread"}]},
                    headers=FAC)
    assert r.status_code == 200, r.text

    released = {g["grade"]["question_id"]: g for g in client.get("/students/me/grades", headers=C1).json()}
    assert set(released) == {"Q1", "Q2"}
    assert released["Q1"]["grade"]["marks"] == teacher_q1
    assert released["Q1"]["engine_marks"] == engine_q1
    assert client.get("/review/queue", headers=FAC).json() == []
    with sessions() as s:
        overrides = s.scalars(select(db.Override)).all()
        assert [(o.engine_marks, o.teacher_marks) for o in overrides] == [(engine_q1, teacher_q1)]


def test_other_students_cannot_see_submission_or_pages(env):
    client, *_ = env
    aid = make_assignment(client)
    sid = upload(client, aid).json()["submission_id"]
    assert client.get(f"/submissions/{sid}", headers=C1B).status_code == 404
    assert client.get(f"/submissions/{sid}/pages/1.png", headers=C1B).status_code == 404
    assert client.get(f"/submissions/{sid}/pages/1.png", headers=C1).status_code == 200
    assert client.get(f"/submissions/{sid}/pages/9.png", headers=FAC).status_code == 404


def test_rejects_marks_above_max_without_partial_apply(env):
    client, *_ = env
    aid = make_assignment(client)
    sid = upload(client, aid).json()["submission_id"]
    r = client.post(f"/review/{sid}/approve",
                    json={"edits": [{"question_id": "Q2", "marks": 1}, {"question_id": "Q1", "marks": 9}]},
                    headers=FAC)
    assert r.status_code == 422
    assert client.get("/students/me/grades", headers=C1).json() == []
    queue = client.get("/review/queue", headers=FAC).json()
    assert len(queue) == 2


def test_resubmission_replaces_previous(env):
    client, *_ = env
    aid = make_assignment(client)
    first = upload(client, aid).json()["submission_id"]
    second = upload(client, aid).json()["submission_id"]
    assert client.get(f"/submissions/{first}", headers=C1).status_code == 404
    assert client.get(f"/submissions/{second}", headers=C1).status_code == 200
    assert len(client.get("/review/queue", headers=FAC).json()) == 2


def test_bad_uploads(env):
    client, *_ = env
    aid = make_assignment(client)
    assert upload(client, aid, data=b"not a pdf").status_code == 422
    late = make_assignment(client, deadline=datetime.now(UTC) - timedelta(minutes=1))
    assert upload(client, late).status_code == 409
    assert upload(client, aid, headers=C2).status_code == 404  # not their section


def test_engine_failure_marks_submission_failed(env, tmp_path):
    from geu_engine.base import EngineError

    class Broken(MockEngine):
        def grade(self, answers, scheme):
            raise EngineError("quota exhausted")

    sessions = db.make_sessionmaker(f"sqlite:///{tmp_path / 'b.db'}")
    client = TestClient(create_app(sessions=sessions, engine_factory=Broken, data_dir=tmp_path))
    aid = make_assignment(client)
    sid = upload(client, aid).json()["submission_id"]
    sub = client.get(f"/submissions/{sid}", headers=FAC).json()
    assert sub["status"] == "failed" and "quota" in sub["error"]
    assert client.post(f"/review/{sid}/approve", json={"edits": []}, headers=FAC).status_code == 409
