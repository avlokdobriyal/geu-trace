"""Sandboxed C/C++ execution against test cases.

Must run with no network, a CPU/time limit, a memory limit and a throwaway filesystem
(e.g. a locked-down container per run). Never execute student code on the host directly.
"""

from geu_contracts.engine import CodeTestCase, VerificationResult


def run_tests(source: str, language: str, tests: list[CodeTestCase]) -> VerificationResult:
    raise NotImplementedError
