from fractions import Fraction

import pytest

from geu_rag.attendance import outlook, percent_after


def test_exactly_at_requirement():
    o = outlook(60, 80)
    assert o.percent_now == Fraction(3, 4)
    assert o.classes_needed == 0
    assert o.classes_can_skip == 0


def test_short_needs_recovery():
    o = outlook(50, 80)
    assert o.classes_needed == 40
    assert percent_after(50, 80, attend=40) >= Fraction(3, 4)
    assert percent_after(50, 80, attend=39) < Fraction(3, 4)


def test_above_can_skip():
    o = outlook(90, 100)
    assert o.classes_needed == 0
    assert o.classes_can_skip == 20
    assert percent_after(90, 100, skip=20) >= Fraction(3, 4)
    assert percent_after(90, 100, skip=21) < Fraction(3, 4)


def test_just_below_is_not_rounded_up():
    # 74.99...% must not count as 75%
    o = outlook(2999, 4000)
    assert o.percent_now < Fraction(3, 4)
    assert o.classes_needed == 4


def test_what_if_skip_today_attend_two():
    assert percent_after(30, 40, attend=2, skip=1) == Fraction(32, 43)


@pytest.mark.parametrize("a,t", [(-1, 5), (6, 5), (0, -1)])
def test_rejects_bad_input(a, t):
    with pytest.raises(ValueError):
        outlook(a, t)
