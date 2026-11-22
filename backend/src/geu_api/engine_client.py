"""How the backbone reaches the evaluation engine.

If ENGINE_URL is set, call the engine service over HTTP. Otherwise grade in-process with the
MockEngine, so the API runs on its own during early development.
"""

import os

import httpx

from geu_contracts.engine import GradeRequest, GradeResult
from geu_engine.mock import MockEngine


async def grade(request: GradeRequest) -> GradeResult:
    url = os.getenv("ENGINE_URL")
    if not url:
        return await MockEngine().grade(request)
    async with httpx.AsyncClient(base_url=url, timeout=120) as client:
        resp = await client.post("/grade", json=request.model_dump(mode="json"))
        resp.raise_for_status()
        return GradeResult.model_validate(resp.json())
