"""RAG service. All generative endpoints return canned, clearly-marked mock output for now, but
already obey the contract: every answer and every generated question carries a citation.

The /attendance/outlook endpoint is real: it is the deterministic code the agent calls.
"""

from datetime import UTC, datetime
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from geu_contracts.rag import (
    AgentAnswer,
    AgentQuery,
    Citation,
    GeneratedQuestion,
    GenerateQuestionsRequest,
    VivaQuestion,
    VivaStartRequest,
)
from geu_rag.attendance import outlook

app = FastAPI(title="GEU Trace — RAG Services")


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


class AttendanceIn(BaseModel):
    attended: int = Field(ge=0)
    total: int = Field(ge=0)


class AttendanceOut(BaseModel):
    percent_now: float
    classes_needed_for_75: int
    classes_can_skip: int


@app.post("/attendance/outlook", response_model=AttendanceOut)
async def attendance_outlook(body: AttendanceIn) -> AttendanceOut:
    try:
        o = outlook(body.attended, body.total)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e
    return AttendanceOut(
        percent_now=round(float(o.percent_now) * 100, 2),
        classes_needed_for_75=o.classes_needed,
        classes_can_skip=o.classes_can_skip,
    )


@app.post("/agent/ask", response_model=AgentAnswer)
async def ask(query: AgentQuery) -> AgentAnswer:
    # TODO(Priyanshi): intent extraction -> tool call (ERP records / notice retrieval) -> cited answer
    return AgentAnswer(
        answer="[mock] The agent is not wired yet.",
        citations=[Citation(source="mock", fetched_at=datetime.now(UTC))],
    )


@app.post("/generate/questions", response_model=list[GeneratedQuestion])
async def generate_questions(req: GenerateQuestionsRequest) -> list[GeneratedQuestion]:
    # TODO(Priyanshi): retrieve syllabus chunks for req.topics -> generate at req.bloom_level
    return [
        GeneratedQuestion(
            question_text=f"[mock] Question {i + 1} on {req.topics[i % len(req.topics)]}",
            max_marks=5,
            key_points=["[mock key point]"],
            topics=[req.topics[i % len(req.topics)]],
            bloom_level=req.bloom_level,
            grounded_in=[Citation(source=f"syllabus:{req.course_code}", fetched_at=datetime.now(UTC))],
        )
        for i in range(req.count)
    ]


@app.post("/viva/start", response_model=VivaQuestion)
async def viva_start(req: VivaStartRequest) -> VivaQuestion:
    # TODO(Priyanshi): read the approved grade's evidence for this question and probe it
    return VivaQuestion(
        viva_id=str(uuid4()),
        prompt="[mock] Explain, in your own words, the step you wrote here.",
        based_on_evidence="[mock evidence]",
    )
