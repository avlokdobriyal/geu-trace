"""Evaluate the grader against a real teacher's marks (Phase-I study).

Data: Dinesh K P, Anna University, Mendeley Data V1 (2026), DOI 10.17632/sf3kvjwknt.1, CC BY 4.0
(data/datasets/anna-ds-exam). Part II: Q21-Q35, 2 marks each, the dataset's own answer key.

Conditions (one model throughout, no fallback to other models, so every number is comparable):
  A  crop      : locate answers, crop each, grade the crops            (our pipeline, strictness 0.5)
  B  whole     : all pages once with all 15 questions, one call        (no cropping; Levine et al. style)
  C  lenient   : A's located answers re-graded with strictness 0.2     (isolates strictness)
  D  repeat    : A run twice more on the dev scripts                   (run-to-run consistency)
Settings are chosen on a fixed dev split (10 scripts) and reported on the test split (40).

Every call's result is saved under data/eval/<model>/, so the run resumes and never grades twice.

    .venv/bin/python scripts/evaluate.py --conditions A --limit 1     # smoke test
    .venv/bin/python scripts/evaluate.py --conditions A B C D        # everything
"""
from __future__ import annotations

import argparse
import json
import os
import random
import re
import sys
import time
from pathlib import Path

from google.genai import types

from geu_contracts.engine import GradeMode, QuestionScheme, Region
from geu_engine.base import EngineError
from geu_engine.gemini import GRADE_PROMPT, GeminiEngine, _GradeOut, _scheme_text
from geu_engine.images import render_pdf
from geu_engine.runner import build_answers, fill_regions, validate

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "datasets" / "anna-ds-exam"
SCRIPTS = list(range(1, 51))
SEED = 2026  # fixed: the split must never be re-drawn to flatter a result
DEV_SIZE = 10


def split() -> tuple[list[int], list[int]]:
    order = SCRIPTS[:]
    random.Random(SEED).shuffle(order)
    return sorted(order[:DEV_SIZE]), sorted(order[DEV_SIZE:])


def scheme(strictness: float) -> list[QuestionScheme]:
    import csv
    qs = {}
    for line in (DATA / "Question.txt").read_text().splitlines():
        m = re.match(r"^(2[1-9]|3[0-5])\.\s*(.+)$", line.strip())
        if m:
            qs[int(m.group(1))] = m.group(2).strip()
    with open(DATA / "answerkey.txt") as f:
        keys = {int(r["Question_Number"]): r["Correct_Answer"] for r in csv.DictReader(f) if r["Type"] == "Short_Answer"}
    return [QuestionScheme(question_id=f"Q{n}", question_text=qs[n], max_marks=2, key_points=[keys[n]],
                           strictness=strictness, topics=["Data Science"]) for n in range(21, 36)]


class Patient:
    """Same model only: on overload, wait and retry the same model instead of falling back."""

    def __init__(self, engine: GeminiEngine, pause: float):
        self.engine, self.pause = engine, pause

    def __call__(self, fn, *args):
        for attempt in range(8):
            try:
                out = fn(*args)
                time.sleep(self.pause)  # stay under the requests-per-minute limit
                return out
            except EngineError as e:
                if "unavailable" not in str(e) and "timeout" not in str(e).lower():
                    raise
                wait = 30 * (attempt + 1)
                print(f"    busy ({e}); retrying the same model in {wait}s", flush=True)
                time.sleep(wait)
        raise EngineError("model stayed unavailable")


def save(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, indent=1))
    tmp.replace(path)


def grade_whole(engine: GeminiEngine, pages, sch: list[QuestionScheme]):
    """All pages once, all questions in one call."""
    contents: list = [GRADE_PROMPT, "\nThe questions and marking scheme:"]
    contents += ["\n--- " + _scheme_text(q) for q in sch]
    contents.append("\nThe student's whole script follows. Find each answer by its question number.")
    for p in pages:
        contents += [f"Page {p.page_number}:", types.Part.from_bytes(data=p.data, mime_type="image/png")]
    out = engine.call_json(contents, _GradeOut)
    from geu_contracts.engine import QuestionGrade
    grades = [QuestionGrade(question_id=g.question_id, marks=max(0.0, g.marks), max_marks=2,
                            justification=g.justification, evidence_quote=g.evidence_quote, evidence_page=None,
                            confidence=min(1.0, max(0.0, g.confidence)), answer_found=g.answer_found,
                            transcription=g.transcription) for g in out.grades]
    return validate(grades, sch, set())


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="gemini-3.5-flash-lite")
    ap.add_argument("--conditions", nargs="+", default=["A", "B", "C", "D"])
    ap.add_argument("--scripts", type=int, nargs="*", help="override the script list")
    ap.add_argument("--limit", type=int, help="only the first N scripts (smoke test)")
    ap.add_argument("--pause", type=float, default=4.5, help="seconds between calls (15 RPM -> 4s)")
    args = ap.parse_args()

    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        sys.exit("GEMINI_API_KEY is not set (run: set -a; . ../.env; set +a)")
    engine = GeminiEngine(api_key=key, models=[args.model], backoff_s=3, timeout_s=180)
    call = Patient(engine, args.pause)
    out = ROOT / "data" / "eval" / args.model
    dev, test = split()
    save(out / "split.json", {"seed": SEED, "dev": dev, "test": test})
    scripts = args.scripts or SCRIPTS
    if args.limit:
        scripts = scripts[: args.limit]
    normal, lenient = scheme(0.5), scheme(0.2)
    known = {q.question_id for q in normal}
    conds = set(args.conditions)

    def pipeline(pages):
        regions = fill_regions([r for r in call(engine.locate, pages, normal) if r.question_id in known], pages)
        answers, not_located = build_answers(pages, regions, normal, GradeMode.CROP)
        return regions, validate(call(engine.grade, answers, normal), normal, not_located)

    def record(cond, n, seconds, regions, grades, **extra):
        return {"script": f"Student_{n}", "condition": cond, "model": args.model, "seconds": round(seconds, 1),
                "regions": [r.model_dump(mode="json") for r in regions],
                "grades": [g.model_dump(mode="json") for g in grades], **extra}

    for i, n in enumerate(scripts, 1):
        pages = render_pdf((DATA / "Student_Pdf" / f"Student_{n}.pdf").read_bytes())
        print(f"[{i}/{len(scripts)}] Student_{n} ({len(pages)} pages)", flush=True)
        a_path = out / "A" / f"Student_{n}.json"
        if ("A" in conds or "C" in conds) and not a_path.exists():
            t0 = time.monotonic()
            regions, grades = pipeline(pages)
            save(a_path, record("A", n, time.monotonic() - t0, regions, grades))
            print(f"    A  {sum(g.marks for g in grades):4.1f}/30  {time.monotonic() - t0:.0f}s", flush=True)
        b_path = out / "B" / f"Student_{n}.json"
        if "B" in conds and not b_path.exists():
            t0 = time.monotonic()
            grades = call(grade_whole, engine, pages, normal)
            save(b_path, record("B", n, time.monotonic() - t0, [], grades))
            print(f"    B  {sum(g.marks for g in grades):4.1f}/30  {time.monotonic() - t0:.0f}s", flush=True)
        c_path = out / "C" / f"Student_{n}.json"
        if "C" in conds and not c_path.exists():
            t0 = time.monotonic()
            regions = [Region(**r) for r in json.loads(a_path.read_text())["regions"]]
            answers, not_located = build_answers(pages, regions, lenient, GradeMode.CROP)
            grades = validate(call(engine.grade, answers, lenient), lenient, not_located)
            save(c_path, record("C", n, time.monotonic() - t0, regions, grades))
            print(f"    C  {sum(g.marks for g in grades):4.1f}/30  {time.monotonic() - t0:.0f}s", flush=True)
        if "D" in conds and n in dev:
            for run in (2, 3):
                d_path = out / "D" / f"run{run}" / f"Student_{n}.json"
                if d_path.exists():
                    continue
                t0 = time.monotonic()
                regions, grades = pipeline(pages)
                save(d_path, record("D", n, time.monotonic() - t0, regions, grades, run=run))
                print(f"    D{run} {sum(g.marks for g in grades):4.1f}/30  {time.monotonic() - t0:.0f}s", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
