# GEU Trace

*Show your work. So does it.*

GEU Trace is a campus app for Graphic Era Hill University with two halves that share one login:

- **For students, an ERP you can read and ask.** Attendance, fees, exams, results and notices from
  the university ERP, saved on the phone, plus plain-language questions ("Can I skip 2 BI classes?")
  answered from the student's own records, with the record each answer came from.
- **For teachers, a marker that shows its work.** Students upload a scanned handwritten script. A
  vision-language model finds each answer on the page and marks it against the teacher's key points,
  quoting the student's own words as evidence. Nothing reaches a student until the teacher approves it.

Major project, B.Tech CSE 2026–27, Team CSE27-115.

## Contents

- [What it does](#what-it-does)
- [Phase I results](#phase-i-results)
- [Repository layout](#repository-layout)
- [Running it](#running-it)
- [API](#api)
- [Design rules](#design-rules)
- [Status and Phase II](#status-and-phase-ii)
- [Team and credits](#team-and-credits)

## What it does

### Student side

| Feature | How it works |
|---|---|
| ERP login | The student types their ERP ID, password and CAPTCHA in the app, and the phone talks to the ERP directly. The password never reaches our server. Saving the login is optional and keeps it in the phone's keystore behind the fingerprint or screen lock. |
| Offline records | Records are cached in SQLite on the phone and every screen renders from that copy. A refresh that fails never clears what is already there. Each number shows when it was last synced. |
| Home | Attendance, fee due, assignments and the next exam on one screen, plus notices. |
| Attendance what-if | Tap "attend" or "miss" to see where the percentage would land, and how many classes it takes to get back to 75% (or how many you can still miss). |
| Academics and fees | Timetable, exam schedule, results with SGPA, notices, fee balance and instalments. |
| Ask | Questions in English or Hinglish. The language model only works out what is being asked; the numbers are computed by code, and the answer lists its sources. If it can't cite it, it won't say it. |
| Assignments | See the assignments for your section, upload one scanned PDF, and see your marks with the reason for each once the teacher releases them. |

The app also has a sample-data mode (a made-up "Sample Student"), used for demos and screenshots.

### Teacher side (in the same app)

| Feature | How it works |
|---|---|
| New assignment | Questions, marks and key points for the sections it targets. Questions left without key points get a drafted set, made once when the assignment is created and flagged until the teacher confirms or edits it. |
| Grading | PDF to page images, then the model draws a box around each answer, the answers are cropped, and each crop is graded against the key points. Every question gets marks, a justification, a quote from the student's answer and a confidence. The runner enforces the rules no matter which model is underneath: one grade per question, marks within range, evidence present. |
| Review queue | Least confident scripts first. The review screen shows each answer boxed on the page next to the proposed mark and quote. The teacher can change a mark, regrade, or approve and release. |
| Hard gate | Students only ever see grades a teacher has approved. Every change the teacher makes is logged; those overrides are the ground truth for evaluating the grader. |
| Copy check | Winnowing fingerprints (the method behind MOSS) over each answer's transcription, compared question by question. Text from the question or the key points, or text most of the class wrote, is ignored. The result is evidence for the teacher, never an automatic penalty. |

## Phase I results

Graded against a real teacher's marks on 40 handwritten scripts (598 answers, 2 marks each) from a
public dataset, with the settings chosen on 10 separate scripts first.

| | Our pipeline (crop, then grade) |
|---|---|
| Exact agreement with the teacher | 63.0% |
| Within half a mark | 72.1% |
| Quadratic weighted kappa | 0.72 |
| Script totals, Pearson r | 0.79 |
| Answers found on the page | 98.4% |

The grader is stricter than the teacher (−0.19 marks per answer on average), which is one reason the
teacher stays in charge. Full method, all four conditions, confidence analysis and limits:
[docs/EVALUATION.md](docs/EVALUATION.md).

## Repository layout

```
apps/student/          React Native + Expo app (Android today, iOS from the same code)
  src/app/student/       student screens: home, attendance, academics, fees, assignments, Ask
  src/app/teacher/       teacher screens: assignments, review queue, review page
  src/components/        UI kit (page view with answer boxes, grade card, attendance meter)
  src/lib/erp/           ERP client, normaliser, SQLite cache, sample data
backend/               one Python project (FastAPI)
  src/geu_contracts/     shared data shapes (pydantic) for the engine, Q&A and platform
  src/geu_api/           the API: identity, assignments, submissions, the review hard gate
  src/geu_engine/        grading engines (Gemini, and a mock for tests) and the runner
  src/geu_rag/           cited Q&A, attendance maths, key-point drafting
  src/geu_integrity/     copy check
  scripts/               seed_demo.py, evaluate.py, analyze.py
  tests/                 pytest suite
infra/                 docker-compose for PostgreSQL + MinIO (Phase II)
docs/                  design, ERP integration, Android build, demo data, evaluation
```

## Running it

Developed on Fedora 44 with Python 3.14 and Node 24.

### Backend

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
cp ../.env.example ../.env          # then set GEMINI_API_KEY, or GRADING_ENGINE=mock to run offline
.venv/bin/uvicorn geu_api.main:create_app --factory --env-file ../.env --port 8000
```

Interactive API docs: <http://localhost:8000/docs>. Data (SQLite database and uploaded scripts) goes
to `backend/data/`, which is git-ignored.

Tests and lint:

```bash
.venv/bin/pytest -q
.venv/bin/ruff check src tests scripts
```

Demo data (the backend must be running):

```bash
.venv/bin/python scripts/seed_demo.py
```

This creates a "Data Science test, Part II" assignment and grades eight real scripts from the public
dataset. The dataset itself is not in this repo; see [docs/DEMO-DATA.md](docs/DEMO-DATA.md) for how to
get it.

### Student app

```bash
cd apps/student
npm install
npx expo start
```

To build a release APK for a phone, and how the phone reaches the backend (`adb reverse`), see
[docs/ANDROID-BUILD.md](docs/ANDROID-BUILD.md).

## API

| Area | Endpoints |
|---|---|
| Identity | `POST /auth/student`, `POST /auth/sign-out`, `GET /me` |
| Assignments | `POST /assignments`, `GET /assignments`, `GET /assignments/{id}`, `PUT /assignments/{id}/questions/{qid}/key-points` |
| Submissions | `POST /assignments/{id}/submissions`, `GET /assignments/{id}/submissions`, `GET /submissions/{sid}`, `GET /submissions/{sid}/pages/{n}.png`, `POST /submissions/{sid}/regrade` |
| Review gate | `GET /review/queue`, `GET /submissions/{sid}/grades`, `POST /review/{sid}/approve` |
| Students | `GET /students/me/grades` (approved grades only) |
| Copy check | `GET /assignments/{id}/similarity` |
| Q&A | `POST /qa`, `POST /attendance/outlook` |

## Design rules

1. **Traceability.** Every answer cites its source record and sync time. Every mark cites the
   student's own words.
2. **The teacher is a hard gate.** No automated grade is shown to a student before a teacher approves it.
3. **The language model never does arithmetic.** It turns a question into a structured intent; code
   computes the number (attendance uses exact fractions, so 74.999% never shows as 75%).
4. **ERP credentials stay on the phone.** The server only receives normalised records. The app never
   solves the CAPTCHA, imitates the ERP's own clients, or writes anything to the ERP.
5. **Offline first.** Fetch, cache, render from the cache.
6. **The engine is model-agnostic.** Page images and a marking scheme in; per question marks,
   justification, evidence quote and confidence out.

## Status and Phase II

Working now: everything in [What it does](#what-it-does), end to end on a phone, with 70 backend tests.

Known limits, stated openly:

- The server trusts the student identity the app reports, because checking it would mean sending the
  ERP session to the server. Phase II needs an attestation step.
- Teachers use demo accounts until the faculty side of the ERP login is mapped.
- Storage is SQLite and local files; PostgreSQL + pgvector and MinIO (`infra/`) come in Phase II.
- iOS is built from the same code and configured, but not yet tested on a device.

Phase II: the OCR-pipeline baseline to compare against the one-pass model, checks for maths and code
answers, an AI viva, faculty analytics, teacher login through the ERP, a pilot with our department's
teachers, and the fairness analysis.

## Team and credits

Avlok Dobriyal (lead), Priyanshi Aswal, Yug Rajput. Mentor: Dr. Vikrant Sharma, Assistant Professor,
Department of Computer Science and Engineering, Graphic Era Hill University, Dehradun.

Handwritten scripts used for the demo and the evaluation: Dinesh K P, *A Dataset of Digitized Student
Examination Papers, Answer Keys, and Manual Evaluations for Automated Grading Research*, Mendeley Data
V1, 2026, DOI [10.17632/sf3kvjwknt.1](https://doi.org/10.17632/sf3kvjwknt.1), CC BY 4.0.
