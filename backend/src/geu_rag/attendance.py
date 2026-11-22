"""Deterministic attendance maths. The language model only extracts the intent (which subject,
how many classes attended / skipped); this module computes the number. Exact fractions, no floats,
so 74.999% can never be shown as 75%.

Synopsis eq. (4.1): attendance after attending the next n classes = (a + n) / (t + n).
"""

from dataclasses import dataclass
from fractions import Fraction
from math import ceil, floor

REQUIRED = Fraction(75, 100)


@dataclass(frozen=True)
class AttendanceOutlook:
    attended: int
    total: int
    percent_now: Fraction
    classes_needed: int  # consecutive classes to attend to reach the requirement (0 if already there)
    classes_can_skip: int  # classes that can be missed while staying at/above the requirement


def _validate(attended: int, total: int) -> None:
    if total < 0 or attended < 0 or attended > total:
        raise ValueError("need 0 <= attended <= total")


def percent_after(attended: int, total: int, attend: int = 0, skip: int = 0) -> Fraction:
    """Attendance fraction after attending `attend` more classes and skipping `skip` more."""
    _validate(attended, total)
    if attend < 0 or skip < 0:
        raise ValueError("attend and skip must be non-negative")
    denom = total + attend + skip
    if denom == 0:
        raise ValueError("no classes held")
    return Fraction(attended + attend, denom)


def outlook(attended: int, total: int, required: Fraction = REQUIRED) -> AttendanceOutlook:
    _validate(attended, total)
    if not (0 < required < 1):
        raise ValueError("required must be strictly between 0 and 1")
    now = Fraction(attended, total) if total else Fraction(1)
    # smallest n with (a + n) / (t + n) >= r  <=>  n >= (r t - a) / (1 - r)
    needed = max(0, ceil((required * total - attended) / (1 - required)))
    # largest k with a / (t + k) >= r  <=>  k <= a / r - t
    can_skip = max(0, floor(attended / required - total))
    return AttendanceOutlook(attended, total, now, needed, can_skip)
