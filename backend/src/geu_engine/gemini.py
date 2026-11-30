"""Gemini engine (Path A): a vision-language model locates and grades handwritten answers.

Two model calls per submission, to stay inside free-tier quotas:
  1. locate: all pages in, a box per answer out (Gemini's [ymin, xmin, ymax, xmax] 0-1000 boxes)
  2. grade:  all answer images in, one structured grade per question out
Temperature 0 and schema-constrained JSON (Tonmoy et al. 2026 saw frequent broken JSON and
run-to-run mark changes from open models without these).
"""

import json
import logging
import time

from google import genai
from google.genai import errors, types
from pydantic import BaseModel, Field, ValidationError

from geu_contracts.engine import AnswerImage, PageImage, QuestionGrade, QuestionScheme, Region
from geu_engine.base import EngineError
from geu_engine.images import from_normalized

log = logging.getLogger(__name__)

# 404: model retired or renamed by Google; skip it rather than fail the whole chain.
RETRYABLE = {404, 429, 500, 502, 503, 504}
QUICK_RETRY = {500, 502, 503}   # fail fast, worth one retry; 504 already cost a full timeout
COOLDOWN_S = 600.0              # a model that just failed is tried last for this long
_cooldown_until: dict[str, float] = {}  # shared across engine instances (one per submission)


# ---- what the model must return ----------------------------------------------------------------

class _Located(BaseModel):
    question_id: str
    page: int
    box_2d: list[int] = Field(description="[ymin, xmin, ymax, xmax], each 0-1000")


class _LocateOut(BaseModel):
    answers: list[_Located]


class _Graded(BaseModel):
    question_id: str
    answer_found: bool
    transcription: str = Field(description="the student's answer, transcribed as written")
    evidence_quote: str = Field(description="exact words from the transcription the mark rests on")
    marks: float
    justification: str
    confidence: float = Field(description="0 to 1")


class _GradeOut(BaseModel):
    grades: list[_Graded]


# ---- prompts -----------------------------------------------------------------------------------

LOCATE_PROMPT = """You are looking at the pages of one student's handwritten answer script.
Students usually label each answer with a question number ("Q1", "1.", "Ans 2", "Q.3 (b)"), but their
numbering may differ from ours (for example a sheet that says "23." for our Q1) or be missing.

Find where the answer to each of these questions is written:
{questions}

Match an answer to a question by its label when the label fits, otherwise by what the answer is about.
If the script answers only one of these questions and has no label, that answer still counts.

Rules:
- Return one entry per question per page it appears on. An answer can continue onto the next page.
- box_2d is [ymin, xmin, ymax, xmax] on a 0-1000 scale of that page. Cover the whole answer,
  including working, diagrams and crossed-out text, from its label down to where the next answer starts.
- "page" is the page number shown before each image.
- Leave out a question if you cannot find its answer. Do not guess a location."""

GRADE_PROMPT = """You are helping a university teacher grade a handwritten assignment. Your marks are a
first pass: the teacher reviews and approves every mark before a student sees it.

For each question below you get the marking scheme and the image(s) of the student's answer.
For every question:
1. Transcribe the student's answer exactly as written (keep their spelling and wording).
2. Grade it strictly against the marking scheme. Award marks only for what is on the page.
   Do not reward length, fluency or neat handwriting, and do not penalise weak English if the
   subject content is right, unless the scheme says otherwise.
3. evidence_quote must be copied word for word from your transcription: the part the marks rest on.
   If nothing earns marks, quote the part that shows why.
4. If there is no answer to the question, set answer_found to false and marks to 0.
5. confidence (0 to 1) is how sure you are of the mark. Lower it when the handwriting is hard to
   read, the image is unclear, or the answer is ambiguous.
6. Follow-through marks (on unless the marking scheme says "no follow-through"): if a mistake early
   in an answer carries into later steps, take marks off once, for the mistake itself. Later steps
   done correctly from the wrong value still earn their marks. A final answer that must be a specific
   value is still wrong if it is not that value. Say in the justification where follow-through applied.

Return exactly one entry per question id."""


def _scheme_text(q: QuestionScheme) -> str:
    lines = [f"Question {q.question_id} (max {q.max_marks:g} marks): {q.question_text}"]
    if q.key_points:
        lines.append("Key points / model answer:\n" + "\n".join(f"- {k}" for k in q.key_points))
    lines.append("Partial marks allowed." if q.partial_marks else "All-or-nothing: no partial marks.")
    if q.ignore:
        lines.append("Ignore: " + ", ".join(q.ignore))
    lines.append(f"Strictness: {q.strictness:.1f} (0 = lenient, 1 = strict)")
    return "\n".join(lines)


# ---- engine ------------------------------------------------------------------------------------

class GeminiEngine:
    """`models` is a fallback chain: the first is preferred; on overload (5xx), timeout or quota
    (429) the next one is tried. Each free-tier model has its own daily quota."""

    def __init__(self, api_key: str, models: list[str] | str, *, client: genai.Client | None = None,
                 backoff_s: float = 3.0, timeout_s: float = 90.0) -> None:
        models = [m.strip() for m in ([models] if isinstance(models, str) else models) if m.strip()]
        if not api_key and client is None:
            raise EngineError("GEMINI_API_KEY is not set")
        if not models:
            raise EngineError("GEMINI_MODEL is not set")
        self.models = models
        self.used: list[str] = []  # models that actually answered, in call order
        self.backoff_s = backoff_s
        # SDK retries are off (it would otherwise wait minutes on a busy model); we fall back instead.
        self.client = client or genai.Client(api_key=api_key, http_options=types.HttpOptions(
            timeout=int(timeout_s * 1000), retry_options=types.HttpRetryOptions(attempts=1)))

    @property
    def name(self) -> str:
        used = list(dict.fromkeys(self.used)) or self.models[:1]
        return "gemini:" + "+".join(used)

    def call_json(self, contents: list, schema: type[BaseModel]) -> BaseModel:
        """One model call returning `schema`, with the fallback chain. Also used by the Q&A parser."""
        config = types.GenerateContentConfig(
            temperature=0,
            response_mime_type="application/json",
            response_schema=schema,
            media_resolution=types.MediaResolution.MEDIA_RESOLUTION_HIGH,
        )
        failures = []
        now = time.monotonic()
        healthy = [m for m in self.models if _cooldown_until.get(m, 0) <= now]
        cooling = [m for m in self.models if m not in healthy]
        for model in healthy + cooling:
            for attempt in range(2):  # at most one quick retry per model, then fall back
                started = time.monotonic()
                try:
                    resp = self.client.models.generate_content(model=model, contents=contents,
                                                               config=config)
                except errors.APIError as e:
                    failures.append(f"{model}: {e.code}")
                    if e.code not in RETRYABLE:
                        raise EngineError(f"Gemini call failed: {e.code} {e.message}") from e
                    if e.code in QUICK_RETRY and attempt == 0:
                        log.warning("%s returned %s; retrying once in %.0fs", model, e.code, self.backoff_s)
                        time.sleep(self.backoff_s)
                        continue
                    log.warning("%s unavailable (%s); trying next model", model, e.code)
                    _cooldown_until[model] = time.monotonic() + COOLDOWN_S
                    break
                except Exception as e:  # network timeouts surface as transport-library exceptions
                    if "timeout" not in type(e).__name__.lower():
                        raise
                    failures.append(f"{model}: timeout")
                    log.warning("%s timed out; trying next model", model)
                    _cooldown_until[model] = time.monotonic() + COOLDOWN_S
                    break
                parsed = resp.parsed if isinstance(resp.parsed, schema) else None
                if parsed is None:
                    try:
                        parsed = schema.model_validate(json.loads(resp.text or ""))
                    except (ValueError, ValidationError) as e:
                        raise EngineError(
                            f"{model} returned output that does not match the schema: {e}") from e
                usage = getattr(resp, "usage_metadata", None)
                log.info("%s %s answered in %.1fs (prompt=%s output=%s thinking=%s tokens)",
                         model, schema.__name__.strip("_"), time.monotonic() - started,
                         getattr(usage, "prompt_token_count", None),
                         getattr(usage, "candidates_token_count", None),
                         getattr(usage, "thoughts_token_count", None))
                _cooldown_until.pop(model, None)
                self.used.append(model)
                return parsed
        raise EngineError("all Gemini models unavailable: " + ", ".join(failures))

    def locate(self, pages: list[PageImage], questions: list[QuestionScheme]) -> list[Region]:
        listed = "\n".join(f"- {q.question_id}: {q.question_text}" for q in questions)
        contents: list = [LOCATE_PROMPT.format(questions=listed)]
        for p in pages:
            contents += [f"Page {p.page_number}:", types.Part.from_bytes(data=p.data, mime_type="image/png")]
        out = self.call_json(contents, _LocateOut)
        by_page = {p.page_number: p for p in pages}
        regions = []
        for a in out.answers:
            page = by_page.get(a.page)
            if page is None:
                continue
            try:
                box = from_normalized(a.box_2d, page.width, page.height)
            except ValueError:
                continue
            if box.x1 - box.x0 < 10 or box.y1 - box.y0 < 10:
                continue  # degenerate box; treat as not found
            regions.append(Region(question_id=a.question_id, page_number=a.page, box=box))
        return regions

    def grade(self, answers: list[AnswerImage], scheme: list[QuestionScheme]) -> list[QuestionGrade]:
        by_id = {a.question_id: a for a in answers}
        contents: list = [GRADE_PROMPT]
        for q in scheme:
            contents.append("\n--- " + _scheme_text(q) + "\nStudent's answer:")
            a = by_id.get(q.question_id)
            for img in (a.images if a else []):
                contents.append(types.Part.from_bytes(data=img, mime_type="image/png"))
        out = self.call_json(contents, _GradeOut)
        grades = []
        for g in out.grades:
            a = by_id.get(g.question_id)
            grades.append(QuestionGrade(
                question_id=g.question_id, marks=max(0.0, g.marks), max_marks=1,  # runner sets max
                justification=g.justification, evidence_quote=g.evidence_quote,
                evidence_page=a.pages[0] if a and a.pages else None,
                confidence=min(1.0, max(0.0, g.confidence)), answer_found=g.answer_found,
                transcription=g.transcription,
            ))
        return grades
