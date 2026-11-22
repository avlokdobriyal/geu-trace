"""Path B (baseline): handwriting recognition -> text -> LLM grades the text.

Plan:
- OpenCV: orientation + deskew, segment lines.
- TrOCR-class HTR model transcribes each line; keep the transcript (it is inspectable).
- An LLM grades the transcript against the scheme, returning the same QuestionGrade structure.
- The transcript also feeds the integrity module (M3) and the CER-degradation study.
"""

from geu_contracts.engine import GradeRequest, GradeResult


class PipelineEngine:
    name = "pipeline"

    async def grade(self, request: GradeRequest) -> GradeResult:
        raise NotImplementedError("Path B not wired yet — pick the HTR model first")
