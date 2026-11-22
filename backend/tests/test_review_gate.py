"""End-to-end check of the hard gate: a student never sees a grade before the teacher approves it."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from geu_api.main import app
from geu_api.store import Store, store

FAC = {"X-User-Id": "fac-demo"}
C1 = {"X-User-Id": "stu-c1"}
C2 = {"X-User-Id": "stu-c2"}


@pytest.fixture(autouse=True)
def fresh_store(monkeypatch):
    monkeypatch.delenv("ENGINE_URL", raising=False)
    fresh = Store()
    for name in vars(fresh):
        setattr(store, name, getattr(fresh, name))


@pytest.fixture
def client():
    return TestClient(app)


def make_assignment(client, deadline=None):
    body = {
        "title": "OS Assignment 1",
        "course_code": "TCS-701",
        "targets": [{"programme": "BTech-CSE", "semester": 7, "section": "C1"}],
        "deadline": (deadline or datetime.now(UTC) + timedelta(days=3)).isoformat(),
        "scheme": [
            {"question_id": "Q1", "question_text": "Define deadlock.", "max_marks": 5,
             "key_points": ["circular wait", "four conditions"], "topics": ["deadlock"]},
            {"question_id": "Q2", "question_text": "Explain paging.", "max_marks": 5,
             "topics": ["memory management"]},
        ],
    }
    r = client.post("/assignments", json=body, headers=FAC)
    assert r.status_code == 201, r.text
    return r.json()["assignment_id"]


def test_only_targeted_section_sees_assignment(client):
    make_assignment(client)
    assert len(client.get("/assignments", headers=C1).json()) == 1
    assert client.get("/assignments", headers=C2).json() == []


def test_students_cannot_create_assignments(client):
    r = client.post("/assignments", json={}, headers=C1)
    assert r.status_code in (403, 422)


def test_hard_gate_and_override_logging(client):
    aid = make_assignment(client)
    r = client.post(f"/assignments/{aid}/submissions", json=["s3://submissions/x/p1.png"], headers=C1)
    assert r.status_code == 201, r.text
    sid = r.json()["submission_id"]

    # graded, but invisible to the student until approved
    assert client.get("/students/me/grades", headers=C1).json() == []
    queue = client.get("/review/queue", headers=FAC).json()
    assert len(queue) == 2
    confidences = [q["grade"]["confidence"] for q in queue]
    assert confidences == sorted(confidences)
    assert all(q["grade"]["evidence_quote"] for q in queue)

    engine_q1 = next(q for q in queue if q["grade"]["question_id"] == "Q1")["grade"]["marks"]
    teacher_q1 = 0.0 if engine_q1 > 0 else 1.0  # guaranteed to differ from the engine
    r = client.post(f"/review/{sid}/approve",
                    json={"edits": [{"question_id": "Q1", "marks": teacher_q1, "reason": "misread"}]},
                    headers=FAC)
    assert r.status_code == 200, r.text

    released = client.get("/students/me/grades", headers=C1).json()
    assert {g["grade"]["question_id"] for g in released} == {"Q1", "Q2"}
    q1 = next(g for g in released if g["grade"]["question_id"] == "Q1")
    assert q1["grade"]["marks"] == teacher_q1
    assert client.get("/review/queue", headers=FAC).json() == []
    assert len(store.overrides) == 1
    assert store.overrides[0].engine_marks == engine_q1
    assert store.overrides[0].teacher_marks == teacher_q1


def test_rejects_marks_above_max(client):
    aid = make_assignment(client)
    sid = client.post(f"/assignments/{aid}/submissions", json=["p1"], headers=C1).json()["submission_id"]
    r = client.post(f"/review/{sid}/approve", json={"edits": [{"question_id": "Q1", "marks": 9}]},
                    headers=FAC)
    assert r.status_code == 422
    assert client.get("/students/me/grades", headers=C1).json() == []


def test_late_submission_rejected(client):
    aid = make_assignment(client, deadline=datetime.now(UTC) - timedelta(minutes=1))
    r = client.post(f"/assignments/{aid}/submissions", json=["p1"], headers=C1)
    assert r.status_code == 409
