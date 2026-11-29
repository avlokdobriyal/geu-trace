"""M2 — Multimodal Evaluation Engine."""

import os

from geu_engine.base import EngineError, GradingEngine


def build_engine(kind: str | None = None) -> GradingEngine:
    """Engine chosen by GRADING_ENGINE: 'gemini' (default) or 'mock' (tests / offline UI work)."""
    kind = kind or os.getenv("GRADING_ENGINE", "gemini")
    if kind == "mock":
        from geu_engine.mock import MockEngine
        return MockEngine()
    if kind == "gemini":
        from geu_engine.gemini import GeminiEngine
        chain = [os.getenv("GEMINI_MODEL", "")] + os.getenv("GEMINI_FALLBACK_MODELS", "").split(",")
        return GeminiEngine(api_key=os.getenv("GEMINI_API_KEY", ""), models=chain)
    raise EngineError(f"unknown GRADING_ENGINE: {kind}")


__all__ = ["EngineError", "GradingEngine", "build_engine"]
