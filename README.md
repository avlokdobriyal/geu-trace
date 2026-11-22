# GEU Trace

*Show your work. So does it.*

An AI-powered campus platform for intelligent multimodal assessment and academic support,
built on the Graphic Era Hill University ERP identity. Major project, B.Tech CSE 2026–27
(Team CSE27-115).

Every answer cites its source. Every mark cites its evidence. No grade reaches a student until a
teacher approves it.

## Layout

```
apps/
  student/        React Native + Expo student app (Android first)        — Yug
  faculty/        Next.js faculty web app incl. review / approval gate  — Yug
backend/          one Python project, three FastAPI services + shared contracts
  src/geu_contracts/   the three API seams as pydantic models (single source of truth)
  src/geu_api/         backbone: identity, assignments, submissions, review gate  — Yug
  src/geu_engine/      M2 multimodal evaluation engine                            — Avlok
  src/geu_rag/         agent, question generation, viva, attendance maths          — Priyanshi
  tests/
infra/            docker-compose: PostgreSQL + pgvector, MinIO
docs/             project history, plan, ERP integration notes
```

## Getting started

Developed on **Fedora 44 (KDE Plasma)**. Containers run on **Podman** (rootless) via
`podman compose`, not Docker. Images use fully-qualified names so Podman never has to guess a
registry. Prerequisites (most ship with Fedora already):

```bash
sudo dnf install git python3 python3-pip nodejs npm podman podman-compose
```

For testing the student app on a real Android phone over USB you also need
`sudo dnf install android-tools` (adb). Expo Go over Wi-Fi works without it, but firewalld blocks
the Metro port by default, so either use `npx expo start --tunnel` or open the port:

```bash
sudo firewall-cmd --add-port=8081/tcp
```

Backend:

```bash
cd backend
python3 -m venv .venv && . .venv/bin/activate
pip install -e ".[dev]"
pytest
```

Run the services (each in its own terminal, from `backend/` with the venv active):

```bash
uvicorn geu_api.main:app --reload --port 8000
uvicorn geu_engine.main:app --reload --port 8001
uvicorn geu_rag.main:app --reload --port 8002
```

Interactive API docs: http://localhost:8000/docs (and 8001, 8002).

Databases and object storage (not needed yet — the services use in-memory stores for now):

```bash
cp .env.example .env
podman compose -f infra/docker-compose.yml up -d
```

## Status

Skeleton only. Everything behind the contracts is a mock, so all three people can build in
parallel: the API calls the engine's `MockEngine`, the RAG service returns canned cited answers.
The one piece of real logic so far is the deterministic attendance calculator in
`geu_rag/attendance.py`, because the model must never do that arithmetic.

See [docs/PROJECT-HISTORY-AND-PLAN.md](docs/PROJECT-HISTORY-AND-PLAN.md) for the full plan.
