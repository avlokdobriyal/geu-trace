"""Backbone API.

Auth is a placeholder: callers send `X-User-Id` with one of the demo users in store.py. Real auth
will come from an identity token the student app obtains after its on-device ERP login.

The hard gate lives here: engine grades are stored as PENDING_REVIEW, the student endpoint only
ever returns APPROVED grades, and every teacher edit is logged as an Override.
"""

from datetime import UTC, datetime
from typing import Annotated
from uuid import uuid4

from fastapi import Depends, FastAPI, Header, HTTPException

from geu_api import engine_client
from geu_api.store import store
from geu_contracts.engine import GradeRequest, PageRef
from geu_contracts.platform import (
    Assignment,
    AssignmentCreate,
    GradeStatus,
    Identity,
    Override,
    QuestionGradeRecord,
    ReviewDecision,
    Role,
    Submission,
)

app = FastAPI(title="GEU Trace — Backbone API")


def current_user(x_user_id: Annotated[str, Header()]) -> Identity:
    user = store.users.get(x_user_id)
    if user is None:
        raise HTTPException(401, "unknown user")
    return user


def require(role: Role):
    def dep(user: Annotated[Identity, Depends(current_user)]) -> Identity:
        if user.role != role:
            raise HTTPException(403, f"{role} only")
        return user

    return dep


Faculty = Annotated[Identity, Depends(require(Role.FACULTY))]
Student = Annotated[Identity, Depends(require(Role.STUDENT))]


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


@app.get("/me", response_model=Identity)
async def me(user: Annotated[Identity, Depends(current_user)]) -> Identity:
    return user


# ---- assignments --------------------------------------------------------------------------------


@app.post("/assignments", response_model=Assignment, status_code=201)
async def create_assignment(body: AssignmentCreate, teacher: Faculty) -> Assignment:
    if not all(t in teacher.sections for t in body.targets):
        raise HTTPException(403, "can only target sections you teach")
    a = Assignment(assignment_id=str(uuid4()), created_by=teacher.user_id, **body.model_dump())
    store.assignments[a.assignment_id] = a
    return a


@app.get("/assignments", response_model=list[Assignment])
async def list_assignments(user: Annotated[Identity, Depends(current_user)]) -> list[Assignment]:
    if user.role == Role.FACULTY:
        return [a for a in store.assignments.values() if a.created_by == user.user_id]
    return [a for a in store.assignments.values() if any(s in a.targets for s in user.sections)]


# ---- submissions --------------------------------------------------------------------------------


@app.post("/assignments/{assignment_id}/submissions", response_model=Submission, status_code=201)
async def submit(assignment_id: str, page_uris: list[str], student: Student) -> Submission:
    a = store.assignments.get(assignment_id)
    if a is None or not any(s in a.targets for s in student.sections):
        raise HTTPException(404, "assignment not found")
    now = datetime.now(UTC)
    if now > a.deadline:
        raise HTTPException(409, "deadline has passed")
    if not page_uris:
        raise HTTPException(422, "at least one page is required")

    sub = Submission(submission_id=str(uuid4()), assignment_id=assignment_id,
                     student_id=student.user_id, submitted_at=now, page_uris=page_uris)
    store.submissions[sub.submission_id] = sub

    # TODO: move to a background job queue; grading must never sit on the request path.
    result = await engine_client.grade(GradeRequest(
        submission_id=sub.submission_id,
        pages=[PageRef(page_number=i + 1, uri=u) for i, u in enumerate(page_uris)],
        scheme=a.scheme,
    ))
    topics = {q.question_id: q.topics for q in a.scheme}
    for g in result.grades:
        store.grades.append(QuestionGradeRecord(
            submission_id=sub.submission_id, student_id=student.user_id,
            assignment_id=assignment_id, status=GradeStatus.PENDING_REVIEW,
            engine=result.engine, grade=g, topics=topics.get(g.question_id, []),
        ))
    return sub


# ---- the hard gate ------------------------------------------------------------------------------


@app.get("/review/queue", response_model=list[QuestionGradeRecord])
async def review_queue(teacher: Faculty) -> list[QuestionGradeRecord]:
    """Pending grades for this teacher's assignments, least confident first."""
    mine = {a.assignment_id for a in store.assignments.values() if a.created_by == teacher.user_id}
    pending = [r for r in store.grades
               if r.assignment_id in mine and r.status == GradeStatus.PENDING_REVIEW]
    return sorted(pending, key=lambda r: r.grade.confidence)


@app.post("/review/{submission_id}/approve", response_model=list[QuestionGradeRecord])
async def approve(submission_id: str, decision: ReviewDecision,
                  teacher: Faculty) -> list[QuestionGradeRecord]:
    sub = store.submissions.get(submission_id)
    if sub is None or store.assignments[sub.assignment_id].created_by != teacher.user_id:
        raise HTTPException(404, "submission not found")
    records = {r.grade.question_id: r for r in store.grades if r.submission_id == submission_id}
    # validate every edit before changing anything, so a bad edit can't half-apply
    for edit in decision.edits:
        rec = records.get(edit.question_id)
        if rec is None:
            raise HTTPException(422, f"no question {edit.question_id} in this submission")
        if edit.marks > rec.grade.max_marks:
            raise HTTPException(422, f"{edit.question_id}: marks exceed max_marks")
    now = datetime.now(UTC)
    for edit in decision.edits:
        rec = records[edit.question_id]
        if edit.marks != rec.grade.marks:
            store.overrides.append(Override(
                question_id=edit.question_id, engine_marks=rec.grade.marks,
                teacher_marks=edit.marks, teacher_id=teacher.user_id, reason=edit.reason, at=now,
            ))
            rec.grade.marks = edit.marks
    for rec in records.values():
        rec.status = GradeStatus.APPROVED
    return list(records.values())


@app.get("/students/me/grades", response_model=list[QuestionGradeRecord])
async def my_grades(student: Student) -> list[QuestionGradeRecord]:
    """Only approved grades. This filter is the hard gate — never remove it."""
    return [r for r in store.grades
            if r.student_id == student.user_id and r.status == GradeStatus.APPROVED]
