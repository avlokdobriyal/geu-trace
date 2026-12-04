from datetime import UTC, date, datetime

import pytest
from fastapi.testclient import TestClient

from geu_api import db
from geu_api.main import create_app
from geu_contracts.rag import QAContext
from geu_engine.mock import MockEngine
from geu_rag.qa import Intent, answer, pct, remaining_lectures
from tests.conftest import fake_drafter

SYNCED = datetime(2026, 11, 30, 9, 0, tzinfo=UTC)

CTX = QAContext(
    today=date(2026, 12, 1),  # a Tuesday
    attendance=[
        {"code": "TCS726", "name": "Business Intelligence", "attended": 30, "total": 40},
        {"code": "TCS704", "name": "Advanced Computer Architecture", "attended": 20, "total": 32},
    ],
    timetable=[{"day": "Monday", "subjects": ["Business Intelligence(TCS726)"]},
               {"day": "Tuesday", "subjects": ["Business Intelligence(TCS726)", "TCS704"]},
               {"day": "Wednesday", "subjects": ["Advanced Computer Architecture(TCS704)"]}],
    holidays=[{"name": "Winter break", "start": date(2026, 12, 7), "end": date(2026, 12, 7)}],
    results=[{"semester": 5, "sgpa": 7.59, "result": "Pass"}, {"semester": 6, "sgpa": 8.1}],
    marks=[{"semester": 6, "code": "PCS601", "subject": "Compiler Design Lab", "marks": 15, "max_marks": 25}],
    exams=[{"code": "TCS726", "name": "Business Intelligence", "exam_date": date(2026, 12, 15),
            "timing": "Shift 3", "room": "LT 106"}],
    fetched_at={"attendance": SYNCED, "exams": SYNCED},
)


def fixed(intent: Intent):
    return lambda question, subjects: intent


def test_pct_never_rounds_up_to_75():
    from fractions import Fraction
    assert pct(Fraction(2999, 4000)) == "74.9%"
    assert pct(Fraction(3, 4)) == "75.0%"


def test_skip_question_is_computed_and_cited():
    a = answer("can I skip 3 BI classes", CTX, fixed(Intent(intent="attendance_skip", subject="TCS726", count=3)))
    assert "30 of 40" in a.answer and "75.0%" in a.answer       # now exactly 75%
    assert "69.7%" in a.answer and "below 75%" in a.answer       # 30/43, rounded down
    sources = {c.source for c in a.citations}
    assert "erp:attendance" in sources and "erp:exams" in sources
    att = next(c for c in a.citations if c.source == "erp:attendance")
    assert att.fetched_at == SYNCED and "30 of 40" in att.excerpt


def test_needed_and_remaining_lectures():
    a = answer("how many ACA classes do I need", CTX, fixed(Intent(intent="attendance_needed", subject="TCS704")))
    assert "62.5%" in a.answer and "next 16 lectures" in a.answer  # (20+16)/(32+16) = 0.75


def test_remaining_lectures_counts_timetable_minus_holidays():
    # 2-14 Dec, after 1 Dec: Mondays 7 (holiday) & 14, Tuesdays 8; BI on Mon + Tue
    assert remaining_lectures(CTX, "TCS726", "Business Intelligence", date(2026, 12, 15)) == 2


def test_overall_attendance_when_no_subject():
    a = answer("what's my attendance", CTX, fixed(Intent(intent="attendance_status")))
    assert "50 of 72" in a.answer and "all subjects" in a.answer


def test_made_up_subject_is_ignored():
    a = answer("attendance in XYZ999", CTX, fixed(Intent(intent="attendance_status", subject="XYZ999")))
    assert "50 of 72" in a.answer  # fell back to overall, never invented a subject


def test_sgpa_marks_exam_and_unknown():
    assert "8.10" in answer("sgpa sem 6", CTX, fixed(Intent(intent="sgpa", semester=6))).answer
    assert "S5 7.59, S6 8.10" in answer("all sgpa", CTX, fixed(Intent(intent="sgpa"))).answer
    m = answer("compiler lab marks", CTX, fixed(Intent(intent="subject_marks", subject="PCS601")))
    assert "15 / 25" in m.answer and m.citations
    e = answer("when is BI exam", CTX, fixed(Intent(intent="next_exam", subject="TCS726")))
    assert "15 December 2026" in e.answer and "LT 106" in e.answer
    u = answer("what's for lunch", CTX, fixed(Intent(intent="unknown")))
    assert u.intent == "unknown" and not u.citations


def test_no_records_says_so_instead_of_guessing():
    empty = QAContext(today=date(2026, 12, 1))
    a = answer("am I short", empty, fixed(Intent(intent="attendance_status")))
    assert "don't have attendance records" in a.answer and not a.citations


@pytest.fixture
def client(tmp_path):
    sessions = db.make_sessionmaker(f"sqlite:///{tmp_path / 'q.db'}")
    app = create_app(sessions=sessions, engine_factory=MockEngine, data_dir=tmp_path,
                     qa_parser_factory=lambda: fixed(Intent(intent="attendance_skip", subject="TCS726", count=1)),
                     drafter_factory=fake_drafter())
    return TestClient(app)


def test_qa_endpoint_students_only(client):
    body = {"question": "can I skip one BI class?", "context": CTX.model_dump(mode="json")}
    r = client.post("/qa", json=body, headers={"X-User-Id": "stu-c1"})
    assert r.status_code == 200 and "73.1%" in r.json()["answer"]  # 30/41
    assert client.post("/qa", json=body, headers={"X-User-Id": "fac-demo"}).status_code == 403


def test_fee_due_is_read_from_the_record_and_cited():
    from geu_contracts.rag import FeeStatus
    ctx = CTX.model_copy(update={"fees": FeeStatus(balance=12500, total_due=97500, received=85000,
                                                   due_date=date(2026, 12, 15))})
    a = answer("kitni fees baaki hai?", ctx, fixed(Intent(intent="fee_due")))
    assert "₹12,500 is due" in a.answer and "₹97,500" in a.answer and "15 Dec 2026" in a.answer
    covered = ctx.model_copy(update={"fees": FeeStatus(balance=0, total_due=211300, received=131030, scholarship=80270)})
    assert "a scholarship covered ₹80,270" in answer("fees?", covered, fixed(Intent(intent="fee_due"))).answer
    assert a.citations[0].source == "erp:fees"
    paid = ctx.model_copy(update={"fees": FeeStatus(balance=0, total_due=150000, received=150000)})
    assert "Nothing is due" in answer("fees?", paid, fixed(Intent(intent="fee_due"))).answer
    assert "₹1,50,000" in answer("fees?", paid, fixed(Intent(intent="fee_due"))).answer
