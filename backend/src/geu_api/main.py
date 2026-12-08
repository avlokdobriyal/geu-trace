"""GEU Trace backend (Phase I): one FastAPI service.

The hard gate lives here: engine grades are stored PENDING_REVIEW, the student endpoints only ever
return APPROVED grades, and every teacher change to an engine mark is logged as an Override.
"""

import hashlib
import logging
import os
import secrets
import shutil
import time
from collections.abc import Callable
from datetime import UTC, timedelta
from typing import Annotated
from uuid import uuid4

from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse
from PIL import Image
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from geu_api import db
from geu_api.users import DEMO_USERS
from geu_contracts.engine import GradeMode, PageImage, QuestionGrade, QuestionScheme
from geu_contracts.platform import (
    Assignment,
    AssignmentCreate,
    GradeStatus,
    Identity,
    KeyPointsUpdate,
    QuestionGradeRecord,
    ReviewDecision,
    Role,
    Section,
    SimilarityPair,
    SimilarQuestion,
    SubmissionDetail,
    SubmissionOut,
    SubmissionStatus,
    SubmissionSummary,
)
from geu_contracts.rag import AgentAnswer, AgentQuery
from geu_engine import EngineError, GradingEngine, build_engine
from geu_engine.images import render_pdf
from geu_engine.runner import run
from geu_integrity.similarity import Answer, compare
from geu_rag.attendance import outlook
from geu_rag.qa import IntentParser, answer, gemini_parser
from geu_rag.rubric import CallJson, draft_missing_key_points

log = logging.getLogger(__name__)
MAX_UPLOAD_BYTES = 25 * 1024 * 1024


def default_qa_parser() -> IntentParser:
    """Intent parsing is a small text task: use the cheap high-quota Flash-Lite models."""
    from geu_engine.gemini import GeminiEngine
    chain = [os.getenv("QA_MODEL", "gemini-3.5-flash-lite")] + \
        os.getenv("QA_FALLBACK_MODELS", "gemini-3.1-flash-lite,gemini-3.6-flash").split(",")
    return gemini_parser(GeminiEngine(api_key=os.getenv("GEMINI_API_KEY", ""), models=chain).call_json)


def default_drafter() -> CallJson:
    """Drafting a marking scheme means solving the question: use the main (stronger) model chain."""
    from geu_engine.gemini import GeminiEngine
    chain = [os.getenv("GEMINI_MODEL", "")] + os.getenv("GEMINI_FALLBACK_MODELS", "").split(",")
    return GeminiEngine(api_key=os.getenv("GEMINI_API_KEY", ""), models=chain).call_json


def create_app(sessions: sessionmaker | None = None,
               engine_factory: Callable[[], GradingEngine] = build_engine,
               data_dir=None,
               qa_parser_factory: Callable[[], IntentParser] = default_qa_parser,
               drafter_factory: Callable[[], CallJson] = default_drafter,
               overload_retry_s: float = 60.0) -> FastAPI:
    if not logging.getLogger().handlers:  # uvicorn configures only its own loggers
        logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    sessions = sessions or db.make_sessionmaker()
    data_dir = data_dir or db.DATA_DIR
    mode = GradeMode(os.getenv("GRADE_MODE", GradeMode.CROP))
    app = FastAPI(title="GEU Trace")

    # ---- dependencies ---------------------------------------------------------------------------

    def get_db():
        with sessions() as s:
            yield s

    DB = Annotated[Session, Depends(get_db)]

    def lookup_user(s: Session, user_id: str) -> Identity | None:
        if user_id in DEMO_USERS:
            return DEMO_USERS[user_id]
        u = s.get(db.AppUser, user_id)
        return Identity(user_id=u.user_id, name=u.name, role=u.role, sections=u.sections) if u else None

    def current_user(s: DB, authorization: Annotated[str | None, Header()] = None,
                     x_user_id: Annotated[str | None, Header()] = None) -> Identity:
        if authorization and authorization.lower().startswith("bearer "):
            sess = s.get(db.AppSession, authorization[7:].strip())
            expires = sess.expires_at if sess and sess.expires_at.tzinfo else (
                sess.expires_at.replace(tzinfo=UTC) if sess else None)
            if sess and expires > db.now():
                user = lookup_user(s, sess.user_id)
                if user:
                    return user
            raise HTTPException(401, "session expired; sign in again")
        if x_user_id and x_user_id in DEMO_USERS:
            return DEMO_USERS[x_user_id]
        raise HTTPException(401, "not signed in")

    def require(role: Role):
        def dep(user: Annotated[Identity, Depends(current_user)]) -> Identity:
            if user.role != role:
                raise HTTPException(403, f"{role} only")
            return user
        return dep

    User = Annotated[Identity, Depends(current_user)]
    Faculty = Annotated[Identity, Depends(require(Role.FACULTY))]
    Student = Annotated[Identity, Depends(require(Role.STUDENT))]

    # ---- helpers --------------------------------------------------------------------------------

    def to_assignment(a: db.Assignment, viewer: Identity | None = None) -> Assignment:
        deadline = a.deadline if a.deadline.tzinfo else a.deadline.replace(tzinfo=UTC)
        scheme = [QuestionScheme(**q) for q in a.scheme]
        if viewer is not None and viewer.role == Role.STUDENT:
            # Key points are the answer key: students see the questions only.
            scheme = [q.model_copy(update={"key_points": [], "key_points_drafted": False}) for q in scheme]
        return Assignment(assignment_id=a.id, created_by=a.created_by, title=a.title,
                          course_code=a.course_code, deadline=deadline,
                          targets=a.targets, scheme=scheme)

    def sees(user: Identity, a: db.Assignment) -> bool:
        if user.role == Role.FACULTY:
            return a.created_by == user.user_id
        return any(Section(**t) in user.sections for t in a.targets)

    def to_submission(s: db.Submission, detail: bool = False) -> SubmissionOut:
        base = {"submission_id": s.id, "assignment_id": s.assignment_id, "student_id": s.student_id,
                "submitted_at": s.submitted_at, "status": s.status, "error": s.error,
                "page_count": s.page_count, "engine": s.engine, "mode": s.mode}
        if not detail:
            return SubmissionOut(**base)
        return SubmissionDetail(**base, regions=s.regions or [], page_sizes=page_sizes(s))

    def page_sizes(s: db.Submission) -> list[tuple[int, int]]:
        """Pixel size of each stored page (reads only the PNG header)."""
        sizes = []
        for n in range(1, s.page_count + 1):
            path = submission_dir(s.id) / "pages" / f"p{n}.png"
            if not path.exists():
                return []
            with Image.open(path) as im:
                sizes.append(im.size)
        return sizes

    def to_record(g: db.Grade, sub: db.Submission, scheme: list[dict]) -> QuestionGradeRecord:
        topics = next((q.get("topics", []) for q in scheme if q["question_id"] == g.question_id), [])
        grade = QuestionGrade(**{**g.data, "marks": g.marks})
        return QuestionGradeRecord(submission_id=sub.id, student_id=sub.student_id,
                                   assignment_id=sub.assignment_id, status=g.status,
                                   engine_marks=g.engine_marks, grade=grade, topics=topics)

    def submission_dir(sid: str):
        return data_dir / "submissions" / sid

    def load_owned_submission(s: Session, sid: str, user: Identity) -> tuple[db.Submission, db.Assignment]:
        sub = s.get(db.Submission, sid)
        if sub is None:
            raise HTTPException(404, "submission not found")
        a = s.get(db.Assignment, sub.assignment_id)
        if user.role == Role.FACULTY and a.created_by == user.user_id:
            return sub, a
        if user.role == Role.STUDENT and sub.student_id == user.user_id:
            return sub, a
        raise HTTPException(404, "submission not found")

    # ---- background grading ---------------------------------------------------------------------

    def grade_submission(sid: str) -> None:
        with sessions() as s:
            sub = s.get(db.Submission, sid)
            a = s.get(db.Assignment, sub.assignment_id)
            sub.status = SubmissionStatus.GRADING
            s.commit()
            try:
                pages_dir = submission_dir(sid) / "pages"
                pages = []
                for n in range(1, sub.page_count + 1):
                    path = pages_dir / f"p{n}.png"
                    with Image.open(path) as im:
                        w, h = im.size
                    pages.append(PageImage(page_number=n, width=w, height=h, data=path.read_bytes()))
                scheme = [QuestionScheme(**q) for q in a.scheme]
                try:
                    result = run(engine_factory(), pages, scheme, mode)
                except EngineError as e:
                    # Every model busy at once (Google-side overload) usually clears within a minute:
                    # wait and try once more before failing the script.
                    if "unavailable" not in str(e):
                        raise
                    log.warning("all models busy for %s; retrying in %.0fs", sid, overload_retry_s)
                    time.sleep(overload_retry_s)
                    result = run(engine_factory(), pages, scheme, mode)
            except (EngineError, OSError, ValueError) as e:
                log.exception("grading failed for %s", sid)
                sub.status, sub.error = SubmissionStatus.FAILED, str(e)
                s.commit()
                return
            for old in s.scalars(select(db.Grade).where(db.Grade.submission_id == sid)):
                s.delete(old)
            for g in result.grades:
                s.add(db.Grade(submission_id=sid, question_id=g.question_id, marks=g.marks,
                               engine_marks=g.marks, max_marks=g.max_marks, confidence=g.confidence,
                               data=g.model_dump(mode="json")))
            sub.status, sub.error = SubmissionStatus.GRADED, None
            sub.engine, sub.mode = result.engine, result.mode
            sub.regions = [r.model_dump(mode="json") for r in result.regions]
            s.commit()

    # ---- routes ---------------------------------------------------------------------------------

    @app.get("/health")
    def health() -> dict:
        return {"status": "ok", "grade_mode": mode}

    @app.get("/me", response_model=Identity)
    def me(user: User) -> Identity:
        return user

    class StudentSignIn(BaseModel):
        """What the phone read from the student's own ERP profile after a successful ERP login."""
        student_id: str = Field(min_length=3, max_length=32, pattern=r"^[A-Za-z0-9-]+$")
        name: str = Field(min_length=1, max_length=120)
        programme: str = Field(min_length=1, max_length=80)
        semester: int = Field(ge=1, le=10)
        section: str = Field(min_length=1, max_length=10)

    class SignInOut(BaseModel):
        token: str
        user: Identity

    @app.post("/auth/student", response_model=SignInOut)
    def student_sign_in(body: StudentSignIn, s: DB) -> SignInOut:
        uid = f"erp:{body.student_id}"
        section = Section(programme=body.programme.strip(), semester=body.semester,
                          section=body.section.strip().upper())
        u = s.get(db.AppUser, uid)
        if u is None:
            u = db.AppUser(user_id=uid, name=body.name.strip(), role=Role.STUDENT, sections=[])
            s.add(u)
        u.name, u.sections = body.name.strip(), [section.model_dump()]  # semester/section change yearly
        token = secrets.token_urlsafe(32)
        s.add(db.AppSession(token=token, user_id=uid, expires_at=db.now() + timedelta(days=30)))
        s.commit()
        return SignInOut(token=token, user=Identity(user_id=uid, name=u.name, role=Role.STUDENT,
                                                    sections=[section]))

    @app.post("/auth/sign-out", status_code=204)
    def sign_out(s: DB, authorization: Annotated[str | None, Header()] = None) -> None:
        if authorization and authorization.lower().startswith("bearer "):
            sess = s.get(db.AppSession, authorization[7:].strip())
            if sess:
                s.delete(sess)
                s.commit()

    @app.post("/assignments", response_model=Assignment, status_code=201)
    def create_assignment(body: AssignmentCreate, teacher: Faculty, s: DB) -> Assignment:
        if not all(t in teacher.sections for t in body.targets):
            raise HTTPException(403, "can only target sections you teach")
        ids = [q.question_id for q in body.scheme]
        if len(set(ids)) != len(ids):
            raise HTTPException(422, "question ids must be unique")
        # Only the server marks key points as drafted; whatever the teacher typed is theirs.
        scheme = [q.model_copy(update={"key_points_drafted": False}) for q in body.scheme]
        if any(not q.key_points for q in scheme):
            try:
                scheme = draft_missing_key_points(scheme, drafter_factory())
            except EngineError as e:  # grading still works without key points; just less consistent
                log.warning("could not draft key points: %s", e)
        a = db.Assignment(id=str(uuid4()), title=body.title, course_code=body.course_code,
                          created_by=teacher.user_id, deadline=body.deadline,
                          targets=[t.model_dump() for t in body.targets],
                          scheme=[q.model_dump(mode="json") for q in scheme])
        s.add(a)
        s.commit()
        return to_assignment(a)

    @app.get("/assignments", response_model=list[Assignment])
    def list_assignments(user: User, s: DB) -> list[Assignment]:
        rows = s.scalars(select(db.Assignment).order_by(db.Assignment.created_at.desc()))
        return [to_assignment(a, user) for a in rows if sees(user, a)]

    @app.get("/assignments/{assignment_id}", response_model=Assignment)
    def get_assignment(assignment_id: str, user: User, s: DB) -> Assignment:
        a = s.get(db.Assignment, assignment_id)
        if a is None or not sees(user, a):
            raise HTTPException(404, "assignment not found")
        return to_assignment(a, user)

    @app.get("/assignments/{assignment_id}/similarity", response_model=list[SimilarityPair])
    def similarity(assignment_id: str, teacher: Faculty, s: DB) -> list[SimilarityPair]:
        """Copy check across this assignment's graded submissions (teacher only)."""
        a = s.get(db.Assignment, assignment_id)
        if a is None or not sees(teacher, a):
            raise HTTPException(404, "assignment not found")
        subs = s.scalars(select(db.Submission).where(db.Submission.assignment_id == assignment_id,
                                                     db.Submission.status == SubmissionStatus.GRADED)).all()
        if len(subs) < 2:
            return []
        ids = [sub.id for sub in subs]
        answers = [Answer(g.submission_id, g.question_id, g.data.get("transcription") or "")
                   for g in s.scalars(select(db.Grade).where(db.Grade.submission_id.in_(ids)))]
        shared = {q["question_id"]: " ".join([q["question_text"], *q.get("key_points", [])]) for q in a.scheme}
        hashes = {}
        for sub in subs:
            f = submission_dir(sub.id) / "original.pdf"
            if f.exists():
                hashes[sub.id] = hashlib.sha256(f.read_bytes()).hexdigest()
        names = {}
        for sub in subs:
            u = lookup_user(s, sub.student_id)
            names[sub.id] = u.name if u else sub.student_id
        return [SimilarityPair(
            submission_a=p.a, student_a=names[p.a], submission_b=p.b, student_b=names[p.b],
            score=p.score, level=p.level, identical_file=p.identical_file,
            questions=[SimilarQuestion(question_id=q.question_id, score=q.score, passages=q.passages)
                       for q in p.questions])
            for p in compare(answers, shared, hashes)]

    @app.put("/assignments/{assignment_id}/questions/{question_id}/key-points", response_model=Assignment)
    def set_key_points(assignment_id: str, question_id: str, body: KeyPointsUpdate,
                       teacher: Faculty, s: DB) -> Assignment:
        """Edit or confirm key points. Grades already made keep their marks; regrade to apply."""
        a = s.get(db.Assignment, assignment_id)
        if a is None or not sees(teacher, a):
            raise HTTPException(404, "assignment not found")
        points = [k.strip() for k in body.key_points if k.strip()]
        if not points:
            raise HTTPException(422, "key points cannot be empty")
        scheme = [dict(q) for q in a.scheme]
        for q in scheme:
            if q["question_id"] == question_id:
                q["key_points"], q["key_points_drafted"] = points, False
                break
        else:
            raise HTTPException(404, "question not found")
        a.scheme = scheme  # reassign so the JSON column is saved
        s.commit()
        return to_assignment(a, teacher)

    @app.get("/assignments/{assignment_id}/submissions", response_model=list[SubmissionSummary])
    def list_submissions(assignment_id: str, user: User, s: DB) -> list[SubmissionSummary]:
        """Teacher: every submission. Student: only their own (zero or one)."""
        a = s.get(db.Assignment, assignment_id)
        if a is None or not sees(user, a):
            raise HTTPException(404, "assignment not found")
        q = select(db.Submission).where(db.Submission.assignment_id == assignment_id)
        if user.role == Role.STUDENT:
            q = q.where(db.Submission.student_id == user.user_id)
        out = []
        for sub in s.scalars(q.order_by(db.Submission.submitted_at)):
            grades = s.scalars(select(db.Grade).where(db.Grade.submission_id == sub.id)).all()
            approved = bool(grades) and all(g.status == GradeStatus.APPROVED for g in grades)
            student = lookup_user(s, sub.student_id)
            out.append(SubmissionSummary(
                **to_submission(sub).model_dump(),
                student_name=student.name if student else sub.student_id,
                approved=approved,
                total_marks=sum(g.marks for g in grades) if approved or user.role == Role.FACULTY else None,
                max_marks=sum(g.max_marks for g in grades) if grades else None,
            ))
        return out

    @app.get("/submissions/{sid}/grades", response_model=list[QuestionGradeRecord])
    def submission_grades(sid: str, user: User, s: DB) -> list[QuestionGradeRecord]:
        """Teacher: every grade (for the review screen). Student: approved grades only."""
        sub, a = load_owned_submission(s, sid, user)
        q = select(db.Grade).where(db.Grade.submission_id == sid)
        if user.role == Role.STUDENT:
            q = q.where(db.Grade.status == GradeStatus.APPROVED)
        order = {qq["question_id"]: i for i, qq in enumerate(a.scheme)}
        grades = sorted(s.scalars(q), key=lambda g: order.get(g.question_id, 99))
        return [to_record(g, sub, a.scheme) for g in grades]

    @app.post("/assignments/{assignment_id}/submissions", response_model=SubmissionOut, status_code=202)
    def submit(assignment_id: str, file: UploadFile, student: Student, s: DB,
               background: BackgroundTasks) -> SubmissionOut:
        a = s.get(db.Assignment, assignment_id)
        if a is None or not sees(student, a):
            raise HTTPException(404, "assignment not found")
        deadline = a.deadline if a.deadline.tzinfo else a.deadline.replace(tzinfo=UTC)
        if db.now() > deadline:
            raise HTTPException(409, "deadline has passed")
        data = file.file.read(MAX_UPLOAD_BYTES + 1)
        if len(data) > MAX_UPLOAD_BYTES:
            raise HTTPException(413, "file too large (25 MB max)")
        try:
            pages = render_pdf(data)
        except ValueError as e:
            raise HTTPException(422, str(e)) from e

        sid = str(uuid4())
        pages_dir = submission_dir(sid) / "pages"
        pages_dir.mkdir(parents=True)
        (submission_dir(sid) / "original.pdf").write_bytes(data)
        for p in pages:
            (pages_dir / f"p{p.page_number}.png").write_bytes(p.data)
        # A resubmission before the deadline replaces the previous one.
        for old in s.scalars(select(db.Submission).where(db.Submission.assignment_id == assignment_id,
                                                        db.Submission.student_id == student.user_id)):
            for g in s.scalars(select(db.Grade).where(db.Grade.submission_id == old.id)):
                s.delete(g)
            s.delete(old)
            shutil.rmtree(submission_dir(old.id), ignore_errors=True)
        sub = db.Submission(id=sid, assignment_id=assignment_id, student_id=student.user_id,
                            page_count=len(pages), status=SubmissionStatus.RECEIVED, regions=[])
        s.add(sub)
        s.commit()
        background.add_task(grade_submission, sid)
        return to_submission(sub)

    @app.get("/submissions/{sid}", response_model=SubmissionDetail | SubmissionOut)
    def get_submission(sid: str, user: User, s: DB):
        sub, _ = load_owned_submission(s, sid, user)
        return to_submission(sub, detail=user.role == Role.FACULTY)

    @app.get("/submissions/{sid}/pages/{n}.png")
    def page_image(sid: str, n: int, user: User, s: DB) -> FileResponse:
        sub, _ = load_owned_submission(s, sid, user)
        path = submission_dir(sub.id) / "pages" / f"p{n}.png"
        if not 1 <= n <= sub.page_count or not path.exists():
            raise HTTPException(404, "page not found")
        return FileResponse(path, media_type="image/png")

    @app.post("/submissions/{sid}/regrade", response_model=SubmissionOut, status_code=202)
    def regrade(sid: str, teacher: Faculty, s: DB, background: BackgroundTasks) -> SubmissionOut:
        sub, _ = load_owned_submission(s, sid, teacher)
        if s.scalars(select(db.Grade).where(db.Grade.submission_id == sid,
                                            db.Grade.status == GradeStatus.APPROVED)).first():
            raise HTTPException(409, "already approved; regrading would discard approved marks")
        sub.status = SubmissionStatus.RECEIVED
        s.commit()
        background.add_task(grade_submission, sid)
        return to_submission(sub)

    # ---- the hard gate --------------------------------------------------------------------------

    @app.get("/review/queue", response_model=list[QuestionGradeRecord])
    def review_queue(teacher: Faculty, s: DB) -> list[QuestionGradeRecord]:
        """Pending grades on this teacher's assignments, least confident first."""
        rows = s.execute(
            select(db.Grade, db.Submission, db.Assignment)
            .join(db.Submission, db.Grade.submission_id == db.Submission.id)
            .join(db.Assignment, db.Submission.assignment_id == db.Assignment.id)
            .where(db.Assignment.created_by == teacher.user_id,
                   db.Grade.status == GradeStatus.PENDING_REVIEW)
            .order_by(db.Grade.confidence)
        )
        return [to_record(g, sub, a.scheme) for g, sub, a in rows]

    @app.post("/review/{sid}/approve", response_model=list[QuestionGradeRecord])
    def approve(sid: str, decision: ReviewDecision, teacher: Faculty, s: DB) -> list[QuestionGradeRecord]:
        sub, a = load_owned_submission(s, sid, teacher)
        if sub.status != SubmissionStatus.GRADED:
            raise HTTPException(409, f"submission is {sub.status}, not graded")
        grades = {g.question_id: g for g in s.scalars(select(db.Grade).where(db.Grade.submission_id == sid))}
        for e in decision.edits:  # validate everything before changing anything
            if e.question_id not in grades:
                raise HTTPException(422, f"no question {e.question_id} in this submission")
            if e.marks > grades[e.question_id].max_marks:
                raise HTTPException(422, f"{e.question_id}: marks exceed max_marks")
        stamp = db.now()
        for e in decision.edits:
            g = grades[e.question_id]
            if e.marks != g.marks:
                s.add(db.Override(submission_id=sid, question_id=e.question_id, engine_marks=g.engine_marks,
                                  teacher_marks=e.marks, teacher_id=teacher.user_id, reason=e.reason))
                g.marks = e.marks
        for g in grades.values():
            g.status, g.approved_by, g.approved_at = GradeStatus.APPROVED, teacher.user_id, stamp
        s.commit()
        return [to_record(g, sub, a.scheme) for g in grades.values()]

    @app.get("/students/me/grades", response_model=list[QuestionGradeRecord])
    def my_grades(student: Student, s: DB) -> list[QuestionGradeRecord]:
        """Only approved grades. This filter is the hard gate: never remove it."""
        rows = s.execute(
            select(db.Grade, db.Submission, db.Assignment)
            .join(db.Submission, db.Grade.submission_id == db.Submission.id)
            .join(db.Assignment, db.Submission.assignment_id == db.Assignment.id)
            .where(db.Submission.student_id == student.user_id,
                   db.Grade.status == GradeStatus.APPROVED)
        )
        return [to_record(g, sub, a.scheme) for g, sub, a in rows]

    # ---- cited Q&A over the student's own ERP records ---------------------------------------------

    @app.post("/qa", response_model=AgentAnswer)
    def ask(body: AgentQuery, student: Student) -> AgentAnswer:
        try:
            parse = qa_parser_factory()
            return answer(body.question, body.context, parse)
        except EngineError as e:
            raise HTTPException(503, f"The assistant is busy right now. Try again in a minute. ({e})") from e

    # ---- attendance maths (deterministic; the model never does this) ----------------------------

    class AttendanceIn(BaseModel):
        attended: int = Field(ge=0)
        total: int = Field(ge=0)

    class AttendanceOut(BaseModel):
        percent_now: float
        classes_needed_for_75: int
        classes_can_skip: int

    @app.post("/attendance/outlook", response_model=AttendanceOut)
    def attendance_outlook(body: AttendanceIn) -> AttendanceOut:
        try:
            o = outlook(body.attended, body.total)
        except ValueError as e:
            raise HTTPException(422, str(e)) from e
        return AttendanceOut(percent_now=round(float(o.percent_now) * 100, 2),
                             classes_needed_for_75=o.classes_needed, classes_can_skip=o.classes_can_skip)

    return app
# Run with:  uvicorn geu_api.main:create_app --factory --reload
