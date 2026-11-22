"""Path A (primary): single-pass vision-language grading.

Plan:
- Send each relevant page image + the question's marking scheme to a VLM (Qwen2-VL class, via API).
- Ask for strict JSON matching QuestionGrade; low temperature; tight rubric in the prompt.
- Reject and retry any output whose evidence_quote is empty or marks > max_marks.
- For MATHS / CODE questions, pass the extracted working to verifiers/ and attach the result.
"""

from geu_contracts.engine import GradeRequest, GradeResult


class VLMEngine:
    name = "vlm"

    def __init__(self, model: str, api_key: str) -> None:
        self.model = model
        self.api_key = api_key
        self.name = f"vlm:{model}"

    async def grade(self, request: GradeRequest) -> GradeResult:
        raise NotImplementedError("Path A not wired yet — choose the VLM provider first")
