"""Symbolic maths verification. Candidate library: SymPy (not yet decided)."""

from geu_contracts.engine import VerificationResult


def check_equivalent(student_expr: str, expected_expr: str) -> VerificationResult:
    """Return whether the student's expression is mathematically equivalent to the expected one."""
    raise NotImplementedError
