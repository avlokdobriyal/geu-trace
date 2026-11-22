"""Engine service: POST /grade. Implementation chosen by the GRADING_ENGINE env var."""

import os

from fastapi import FastAPI, HTTPException

from geu_contracts.engine import GradeRequest, GradeResult
from geu_engine.base import GradingEngine
from geu_engine.mock import MockEngine
from geu_engine.pipeline import PipelineEngine
from geu_engine.vlm import VLMEngine


def build_engine(kind: str | None = None) -> GradingEngine:
    kind = kind or os.getenv("GRADING_ENGINE", "mock")
    if kind == "mock":
        return MockEngine()
    if kind == "vlm":
        return VLMEngine(model=os.getenv("VLM_MODEL", "qwen2-vl"), api_key=os.getenv("VLM_API_KEY", ""))
    if kind == "pipeline":
        return PipelineEngine()
    raise ValueError(f"unknown GRADING_ENGINE: {kind}")


app = FastAPI(title="GEU Trace — Evaluation Engine")
engine = build_engine()


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "engine": engine.name}


@app.post("/grade", response_model=GradeResult)
async def grade(request: GradeRequest) -> GradeResult:
    result = await engine.grade(request)
    by_id = {q.question_id: q for q in request.scheme}
    if {g.question_id for g in result.grades} != set(by_id):
        raise HTTPException(502, "engine must return exactly one grade per scheme question")
    for g in result.grades:
        if not g.evidence_quote.strip():
            raise HTTPException(502, f"{g.question_id}: engine returned no evidence quote")
        if g.marks > by_id[g.question_id].max_marks:
            raise HTTPException(502, f"{g.question_id}: marks exceed max_marks")
    return result
