"""M3 copy check: winnowing over answer transcriptions, plus identical-file detection."""

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from geu_api import db
from geu_api.main import create_app
from geu_engine.mock import MockEngine
from geu_integrity.similarity import Answer, compare, fingerprints, passages
from tests.conftest import fake_drafter, make_pdf

ORIGINAL = ("A deadlock happens when every process in a set waits for a resource held by another "
            "process in the set, so none of them can ever continue. The four Coffman conditions are "
            "mutual exclusion, hold and wait, no preemption and circular wait.")
# The same answer with a few words changed and OCR-style noise, as a copied script would look.
COPIED = ("Deadlock happens when every process in a set is waiting for a resource held by another "
          "process in the set so none of them can ever continue. The 4 Coffman conditions are "
          "mutual exclusion, hold & wait, no pre-emption and circular wait.")
OWN = ("If two trains on one track each wait for the other to move first, neither moves. Operating "
       "systems prevent this by ordering resources so a cycle of waiting can never form, or by "
       "detecting the cycle and killing one process.")


def test_winnowing_is_deterministic_and_ignores_case_and_punctuation():
    assert fingerprints(ORIGINAL) == fingerprints(ORIGINAL.upper().replace(",", ""))
    assert fingerprints("too short") == set()


def test_copied_answer_is_flagged_and_own_answer_is_not():
    answers = [Answer("s1", "Q1", ORIGINAL), Answer("s2", "Q1", COPIED), Answer("s3", "Q1", OWN)]
    pairs = compare(answers, {"Q1": "What is a deadlock?"}, {})
    assert [(p.a, p.b) for p in pairs] == [("s1", "s2")]
    p = pairs[0]
    # One copied answer: flagged for a look; "very similar" needs several questions to match.
    assert p.score >= 0.7 and p.level == "medium" and not p.identical_file
    assert any("process in the set" in x for x in p.questions[0].passages)


def test_text_from_the_question_does_not_count():
    question = ("Explain why every process in a set that waits for a resource held by another process "
                "in the set can never continue, giving the four Coffman conditions.")
    a = Answer("s1", "Q1", question + " It is called a deadlock and the OS must break the cycle.")
    b = Answer("s2", "Q1", question + " Starvation differs since a process may still run later on.")
    assert compare([a, b], {"Q1": question}, {}) == []


def test_identical_files_are_flagged_even_without_text():
    pairs = compare([], {}, {"s1": "abc", "s2": "abc", "s3": "def"})
    assert len(pairs) == 1 and pairs[0].identical_file and pairs[0].score == 1.0


def test_passages_quote_the_longest_shared_runs():
    assert "held by another process in the set so none of them can ever continue" in passages(ORIGINAL, COPIED)[0]


def test_endpoint_is_teacher_only_and_flags_the_same_file(tmp_path):
    sessions = db.make_sessionmaker(f"sqlite:///{tmp_path / 's.db'}")
    client = TestClient(create_app(sessions=sessions, engine_factory=MockEngine, data_dir=tmp_path,
                                   drafter_factory=fake_drafter()))
    fac = {"X-User-Id": "fac-demo"}
    aid = client.post("/assignments", headers=fac, json={
        "title": "t", "course_code": "c",
        "targets": [{"programme": "B.Tech (CSE)", "semester": 7, "section": "C1"}],
        "deadline": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
        "scheme": [{"question_id": "Q1", "question_text": "q", "max_marks": 5, "key_points": ["k"]}],
    }).json()["assignment_id"]
    same = make_pdf()
    for user in ("stu-c1", "stu-c1b"):
        r = client.post(f"/assignments/{aid}/submissions", headers={"X-User-Id": user},
                        files={"file": ("s.pdf", same, "application/pdf")})
        assert r.status_code == 202
    assert client.get(f"/assignments/{aid}/similarity", headers={"X-User-Id": "stu-c1"}).status_code == 403
    pairs = client.get(f"/assignments/{aid}/similarity", headers=fac).json()
    assert len(pairs) == 1 and pairs[0]["identical_file"] and pairs[0]["level"] == "high"
    assert {pairs[0]["student_a"], pairs[0]["student_b"]} == {"Demo Student C1", "Demo Student C1 (2)"}


def test_stock_phrases_in_short_answers_are_not_flagged():
    a = Answer("s1", "Q21", "Supervised learning is a type of machine learning that uses labelled data")
    b = Answer("s2", "Q21", "Supervised learning is a type of machine learning that maps inputs to outputs")
    assert compare([a, b], {"Q21": "Define supervised learning."}, {}) == []


def test_copying_across_several_questions_is_very_similar():
    answers = [Answer("s1", "Q1", ORIGINAL), Answer("s2", "Q1", COPIED),
               Answer("s1", "Q2", ORIGINAL + " Prevention needs ordering of locks."),
               Answer("s2", "Q2", COPIED + " Prevention needs ordering of locks.")]
    p = compare(answers, {}, {})[0]
    assert p.level == "high" and len(p.questions) == 2
