"""Seed the demo: a real assignment graded on real handwritten scripts from a public dataset.

Dataset: Dinesh K P, "A Dataset of Digitized Student Examination Papers, Answer Keys, and Manual
Evaluations for Automated Grading Research", Mendeley Data V1 (2026), DOI 10.17632/sf3kvjwknt.1,
CC BY 4.0. Stored (git-ignored) in data/datasets/anna-ds-exam; see SOURCE.md there.

Uses the running API exactly as the app does: the demo teacher creates the assignment (Part II,
Q21-Q35, 2 marks each, the dataset's own questions and answer key), then each script is uploaded
by one demo student and graded before the next one goes in (stays under the free-tier rate limit).

    .venv/bin/python scripts/seed_demo.py            # default 8 scripts, API at localhost:8000
    .venv/bin/python scripts/seed_demo.py --only 11 29
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx

DATA = Path(__file__).resolve().parents[1] / "data" / "datasets" / "anna-ds-exam"
TITLE = "Data Science test, Part II"
# A spread of teacher marks (Part II out of 30): 28.5, 24, 21, 18, 15, 13, 8 (answered all, mostly
# wrong), 5. Script number n is uploaded by demo student sample-0k.
DEFAULT_SCRIPTS = [11, 29, 1, 21, 7, 3, 15, 18]
FAC = {"X-User-Id": "fac-demo"}
C1 = {"programme": "B.Tech (CSE)", "semester": 7, "section": "C1"}


def part_two() -> list[dict]:
    questions = {}
    for line in (DATA / "Question.txt").read_text().splitlines():
        m = re.match(r"^(2[1-9]|3[0-5])\.\s*(.+)$", line.strip())
        if m:
            questions[int(m.group(1))] = m.group(2).strip()
    with open(DATA / "answerkey.txt") as f:
        keys = {int(r["Question_Number"]): r["Correct_Answer"] for r in csv.DictReader(f) if r["Type"] == "Short_Answer"}
    assert sorted(questions) == list(range(21, 36)) == sorted(keys), "dataset files not as expected"
    return [{"question_id": f"Q{n}", "question_text": questions[n], "max_marks": 2, "key_points": [keys[n]],
             "partial_marks": True, "strictness": 0.5, "topics": ["Data Science"]} for n in range(21, 36)]


def teacher_marks() -> dict[int, float]:
    out = {}
    with open(DATA / "Teacher_manual_marks_Anonymized.csv") as f:
        for r in csv.DictReader(f):
            n = int(r["Student_ID"].split("_")[1])
            out[n] = sum(float(v) for i in range(21, 36) if re.fullmatch(r"\d+(\.\d+)?", v := r[str(i)].strip()))
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", default="http://127.0.0.1:8000")
    ap.add_argument("--only", type=int, nargs="*", help="dataset script numbers (default: the demo spread)")
    args = ap.parse_args()
    scripts = args.only or DEFAULT_SCRIPTS
    api = httpx.Client(base_url=args.api, timeout=60)

    existing = [a for a in api.get("/assignments", headers=FAC).json() if a["title"] == TITLE]
    if existing:
        aid = existing[0]["assignment_id"]
        print(f"Using existing assignment {aid}")
    else:
        body = {"title": TITLE, "course_code": "Data Science", "targets": [C1],
                "deadline": (datetime.now(UTC) + timedelta(days=4)).isoformat(), "scheme": part_two()}
        r = api.post("/assignments", json=body, headers=FAC)
        r.raise_for_status()
        aid = r.json()["assignment_id"]
        print(f"Created assignment {aid}")

    teacher = teacher_marks()
    saved = DATA / "demo_mapping.json"
    previous = json.loads(saved.read_text()) if saved.exists() else {}
    mapping = previous.get("students", {}) if previous.get("assignment_id") == aid else {}
    for k, n in enumerate(scripts, start=1):
        student = {"X-User-Id": f"sample-{k:02d}"}
        done = mapping.get(f"sample-{k:02d}", {})
        if done.get("script") == f"Student_{n}" and done.get("status") == "graded":
            print(f"sample-{k:02d} <- Student_{n}: already graded, skipped")
            continue
        pdf = DATA / "Student_Pdf" / f"Student_{n}.pdf"
        r = api.post(f"/assignments/{aid}/submissions", headers=student,
                     files={"file": (pdf.name, pdf.read_bytes(), "application/pdf")})
        r.raise_for_status()
        sid = r.json()["submission_id"]
        started = time.monotonic()
        while True:
            sub = api.get(f"/submissions/{sid}", headers=FAC).json()
            if sub["status"] in ("graded", "failed"):
                break
            time.sleep(5)
        took = time.monotonic() - started
        if sub["status"] == "graded":
            grades = api.get(f"/submissions/{sid}/grades", headers=FAC).json()
            total = sum(g["grade"]["marks"] for g in grades)
            print(f"sample-{k:02d} <- Student_{n}: engine {total:4.1f}/30 vs teacher {teacher[n]:4.1f}/30 "
                  f"({took:.0f}s, {sub['engine']})")
        else:
            print(f"sample-{k:02d} <- Student_{n}: FAILED after {took:.0f}s: {sub['error']}")
        mapping[f"sample-{k:02d}"] = {"script": f"Student_{n}", "submission_id": sid, "status": sub["status"]}
        (DATA / "demo_mapping.json").write_text(json.dumps({"assignment_id": aid, "students": mapping}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
