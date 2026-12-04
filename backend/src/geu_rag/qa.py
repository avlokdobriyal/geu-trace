"""Cited Q&A over the student's own ERP records.

The language model does exactly one thing: turn the question into a structured Intent, choosing a
subject from the list it is given. Everything numeric is computed here, and every answer names the
record it came from and when that record was synced. If it can't cite it, it won't say it.
"""

from collections.abc import Callable
from datetime import UTC, date, datetime, time, timedelta
from fractions import Fraction
from math import floor
from typing import Literal

from pydantic import BaseModel, Field

from geu_contracts.rag import AgentAnswer, Citation, QAContext, SubjectAttendance
from geu_rag.attendance import REQUIRED, outlook, percent_after

IntentName = Literal[
    "attendance_status",   # where do I stand (overall or one subject)
    "attendance_skip",     # what if I skip N classes
    "attendance_after",    # what if I attend A and skip S
    "attendance_needed",   # how many must I attend to reach 75%
    "sgpa",                # SGPA of a semester (or all)
    "subject_marks",       # marks in a subject
    "next_exam",           # when is my (next) exam
    "fee_due",             # how much fee is due, and by when
    "unknown",
]


class Intent(BaseModel):
    intent: IntentName
    subject: str | None = Field(None, description="exactly one of the listed subject codes, or null")
    count: int | None = Field(None, description="classes to skip, for attendance_skip")
    attend: int | None = Field(None, description="classes to attend, for attendance_after")
    skip: int | None = Field(None, description="classes to skip, for attendance_after")
    semester: int | None = None


IntentParser = Callable[[str, list[tuple[str, str]]], Intent]

PARSE_PROMPT = """Classify a university student's question about their own academic records.
Return the intent and its parameters only. Never answer the question yourself.

Intents:
- attendance_status: current attendance, overall or for one subject ("am I short in DBMS?")
- attendance_skip: effect of skipping N more classes ("can I bunk 3 BI classes?") -> count
- attendance_after: effect of attending A and skipping S ("if I attend 2 and skip 1") -> attend, skip
- attendance_needed: how many classes to reach 75%
- sgpa: SGPA / result of a semester -> semester (null for all or latest)
- subject_marks: marks in a subject -> subject, semester if given
- next_exam: when an exam is -> subject (null for the next exam of any subject)
- fee_due: fee balance, how much is pending, fee due date ("kitni fees baaki hai?")
- unknown: anything else

subject must be one of these codes exactly, or null when no single subject is meant:
{subjects}

Question: {question}"""


def gemini_parser(call_json: Callable) -> IntentParser:
    def parse(question: str, subjects: list[tuple[str, str]]) -> Intent:
        listing = "\n".join(f"- {code}: {name}" for code, name in subjects) or "- (none)"
        return call_json([PARSE_PROMPT.format(subjects=listing, question=question)], Intent)
    return parse


# ---- helpers -----------------------------------------------------------------------------------

def pct(f: Fraction) -> str:
    """Percentage rounded DOWN to 1 place, so 74.99% is never shown as 75%."""
    return f"{floor(f * 1000) / 10:.1f}%"  # rounded down, one decimal, same as the app


def subjects_of(ctx: QAContext) -> list[tuple[str, str]]:
    seen: dict[str, str] = {}
    for a in ctx.attendance:
        seen.setdefault(a.code.upper(), a.name)
    for e in ctx.exams:
        seen.setdefault(e.code.upper(), e.name)
    for m in ctx.marks:
        if m.code:
            seen.setdefault(m.code.upper(), m.subject)
    return sorted(seen.items())


def find_attendance(ctx: QAContext, code: str | None) -> SubjectAttendance | None:
    if not code:
        return None
    return next((a for a in ctx.attendance if a.code.upper() == code.upper()), None)


def stamp(ctx: QAContext, source: str) -> datetime:
    return ctx.fetched_at.get(source) or datetime.combine(ctx.today, time(), tzinfo=UTC)


def cite(ctx: QAContext, source: str, excerpt: str) -> Citation:
    return Citation(source=f"erp:{source}", fetched_at=stamp(ctx, source), excerpt=excerpt)


def remaining_lectures(ctx: QAContext, code: str, name: str, until: date) -> int | None:
    """Lectures of a subject from tomorrow up to (excluding) `until`, from the timetable minus holidays."""
    if not ctx.timetable or until <= ctx.today:
        return None
    per_day = {d.day.strip().lower(): sum(1 for s in d.subjects
                                         if code.lower() in s.lower() or name.lower() in s.lower())
               for d in ctx.timetable}
    off = set()
    for h in ctx.holidays:
        d = h.start
        while d <= h.end:
            off.add(d)
            d += timedelta(days=1)
    n, d = 0, ctx.today + timedelta(days=1)
    while d < until:
        if d not in off:
            n += per_day.get(d.strftime("%A").lower(), 0)
        d += timedelta(days=1)
    return n


# ---- answering ---------------------------------------------------------------------------------

def _overall(ctx: QAContext) -> SubjectAttendance | None:
    if not ctx.attendance:
        return None
    return SubjectAttendance(code="ALL", name="all subjects",
                             attended=sum(a.attended for a in ctx.attendance),
                             total=sum(a.total for a in ctx.attendance))


def _attendance(intent: Intent, ctx: QAContext) -> AgentAnswer:
    a = find_attendance(ctx, intent.subject) or (None if intent.subject else _overall(ctx))
    if a is None:
        what = f" for {intent.subject}" if intent.subject else ""
        return AgentAnswer(answer=f"I don't have attendance records{what} yet. Refresh your attendance "
                                  "and ask again.", intent=intent.intent)
    if a.total == 0:
        return AgentAnswer(answer=f"No lectures have been recorded for {a.name} yet, so there is nothing "
                                  "to calculate.", intent=intent.intent,
                           citations=[cite(ctx, "attendance", f"{a.name}: 0 of 0 lectures")])
    o = outlook(a.attended, a.total)
    label = a.name if a.code == "ALL" else f"{a.name} ({a.code})"
    source = cite(ctx, "attendance", f"{label}: attended {a.attended} of {a.total}")
    status = (f"You have attended {a.attended} of {a.total} lectures in {label}: {pct(o.percent_now)}.")

    if intent.intent == "attendance_skip":
        n = max(0, intent.count or 1)
        after = percent_after(a.attended, a.total, skip=n)
        verdict = "still at or above" if after >= REQUIRED else "below"
        room = (f"You can skip at most {o.classes_can_skip} in a row right now." if o.classes_can_skip
                else "You can't skip any right now without dropping below 75%.")
        text = f"{status} If you skip {n} more, you will be at {pct(after)}, {verdict} 75%. {room}"
    elif intent.intent == "attendance_after":
        att, sk = max(0, intent.attend or 0), max(0, intent.skip or 0)
        after = percent_after(a.attended, a.total, attend=att, skip=sk)
        text = f"{status} Attending {att} and skipping {sk} puts you at {pct(after)}."
    elif o.classes_needed:
        text = (f"{status} You are below 75%. You need to attend the next {o.classes_needed} "
                f"lecture{'s' if o.classes_needed != 1 else ''} in a row to get back to 75%.")
    else:
        text = f"{status} You are at or above 75% and can skip up to {o.classes_can_skip} in a row."

    citations = [source]
    exam = next((e for e in ctx.exams if a.code != "ALL" and e.code.upper() == a.code.upper()
                 and e.exam_date > ctx.today), None)
    if exam:
        left = remaining_lectures(ctx, a.code, a.name, exam.exam_date)
        if left is not None:
            text += (f" About {left} more {'lectures are' if left != 1 else 'lecture is'} scheduled before the exam on "
                     f"{exam.exam_date:%d %b} (timetable minus holidays).")
            citations += [cite(ctx, "timetable", "weekly timetable"),
                          cite(ctx, "exams", f"{exam.name}: {exam.exam_date:%d %b %Y}")]
    return AgentAnswer(answer=text, intent=intent.intent, citations=citations)


def _sgpa(intent: Intent, ctx: QAContext) -> AgentAnswer:
    rows = sorted(ctx.results, key=lambda r: r.semester)
    if intent.semester:
        rows = [r for r in rows if r.semester == intent.semester]
    rows = [r for r in rows if r.sgpa is not None]
    if not rows:
        return AgentAnswer(answer="I don't have a result for that semester yet.", intent=intent.intent)
    if intent.semester or len(rows) == 1:
        r = rows[-1]
        text = f"Semester {r.semester}: SGPA {r.sgpa:.2f}" + (f", {r.result}." if r.result else ".")
    else:
        text = "SGPA by semester: " + ", ".join(f"S{r.semester} {r.sgpa:.2f}" for r in rows) + "."
    return AgentAnswer(answer=text, intent=intent.intent,
                       citations=[cite(ctx, "results", f"semester {r.semester}: SGPA {r.sgpa}") for r in rows])


def _marks(intent: Intent, ctx: QAContext) -> AgentAnswer:
    code = (intent.subject or "").lower()
    rows = [m for m in ctx.marks if code and (m.code.lower() == code or code in m.subject.lower())]
    if intent.semester:
        rows = [m for m in rows if m.semester == intent.semester]
    if not rows:
        return AgentAnswer(answer="I couldn't find marks for that subject in your records.", intent=intent.intent)
    parts = [f"{m.subject} (semester {m.semester}): {m.marks:g} / {m.max_marks:g}"
             if m.marks is not None and m.max_marks else f"{m.subject} (semester {m.semester}): not published"
             for m in rows]
    return AgentAnswer(answer="; ".join(parts) + ".", intent=intent.intent,
                       citations=[cite(ctx, "marks", p) for p in parts])


def _exam(intent: Intent, ctx: QAContext) -> AgentAnswer:
    upcoming = sorted((e for e in ctx.exams if e.exam_date >= ctx.today), key=lambda e: e.exam_date)
    if intent.subject:
        upcoming = [e for e in upcoming if e.code.upper() == intent.subject.upper()]
    if not upcoming:
        return AgentAnswer(answer="There is no upcoming exam in your exam schedule for that.", intent=intent.intent)
    e = upcoming[0]
    text = f"{e.name} ({e.code}) is on {e.exam_date:%A %d %B %Y}" + (f", {e.timing}" if e.timing else "") + \
           (f", in {e.room}" if e.room else "") + "."
    return AgentAnswer(answer=text, intent=intent.intent,
                       citations=[cite(ctx, "exams", f"{e.code}: {e.exam_date:%d %b %Y}")])


HELP = ("I can answer questions about your attendance (including what happens if you skip classes), "
        "your marks, SGPA and exam dates.")


def answer(question: str, ctx: QAContext, parse: IntentParser) -> AgentAnswer:
    intent = parse(question, subjects_of(ctx))
    known = {code for code, _ in subjects_of(ctx)}
    if intent.subject and intent.subject.upper() not in known:
        intent = intent.model_copy(update={"subject": None})  # never trust a made-up subject
    if intent.intent.startswith("attendance"):
        return _attendance(intent, ctx)
    if intent.intent == "sgpa":
        return _sgpa(intent, ctx)
    if intent.intent == "subject_marks":
        return _marks(intent, ctx)
    if intent.intent == "next_exam":
        return _exam(intent, ctx)
    if intent.intent == "fee_due":
        return _fees(ctx)
    return AgentAnswer(answer=HELP, intent="unknown")


def _rupees(x: float) -> str:
    """Indian digit grouping: 123456 -> ₹1,23,456."""
    whole = f"{round(x):d}"
    head, tail = whole[:-3], whole[-3:]
    groups = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    return "₹" + ",".join([*groups, tail])


def _fees(ctx: QAContext) -> AgentAnswer:
    f = ctx.fees
    if f is None:
        return AgentAnswer(answer="Your fee details haven't been synced yet. Open Fees and pull down to refresh.",
                           intent="fee_due")
    when = f" The due date is {f.due_date:%-d %b %Y}." if f.due_date else ""
    covered = f" and a scholarship covered {_rupees(f.scholarship)}" if f.scholarship > 0 else ""
    if f.balance <= 0:
        text = f"Nothing is due. Of {_rupees(f.total_due)}, you paid {_rupees(f.received)}{covered}."
    else:
        fine = f", including a fine of {_rupees(f.fine)}" if f.fine > 0 else ""
        text = (f"{_rupees(f.balance)} is due{fine}. Of {_rupees(f.total_due)}, you paid {_rupees(f.received)}{covered}."
                f"{when} You can pay on the ERP website; GEU Trace never takes payments.")
    return AgentAnswer(answer=text, intent="fee_due",
                       citations=[cite(ctx, "fees", f"balance {_rupees(f.balance)} of {_rupees(f.total_due)}")])
