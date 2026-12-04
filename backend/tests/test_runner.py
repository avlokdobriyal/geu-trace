"""Engine-independent checks: cropping, whole-page fallback, output validation."""

import io

from PIL import Image

from geu_contracts.engine import Box, GradeMode, QuestionGrade, QuestionScheme, Region
from geu_engine.images import clamp_box, from_normalized, render_pdf
from geu_engine.mock import MockEngine
from geu_engine.runner import build_answers, run, validate

SCHEME = [QuestionScheme(question_id="Q1", question_text="a", max_marks=5),
          QuestionScheme(question_id="Q2", question_text="b", max_marks=3)]


def size(png: bytes):
    with Image.open(io.BytesIO(png)) as im:
        return im.size


def test_render_and_crop(pdf_bytes):
    pages = render_pdf(pdf_bytes)
    assert len(pages) == 1 and pages[0].width > 1000  # 200 dpi A4 ~ 1654 px wide
    regions = [Region(question_id="Q1", page_number=1, box=Box(x0=100, y0=100, x1=600, y1=400))]
    answers, missing = build_answers(pages, regions, SCHEME, GradeMode.CROP)
    q1 = next(a for a in answers if a.question_id == "Q1")
    w, h = size(q1.images[0])
    assert w < pages[0].width and h < pages[0].height  # actually cropped
    assert missing == {"Q2"}
    q2 = next(a for a in answers if a.question_id == "Q2")
    assert q2.images == [pages[0].data]  # fell back to the whole page


def test_whole_page_mode_ignores_crops(pdf_bytes):
    pages = render_pdf(pdf_bytes)
    regions = [Region(question_id="Q1", page_number=1, box=Box(x0=0, y0=0, x1=10, y1=10))]
    answers, missing = build_answers(pages, regions, SCHEME, GradeMode.WHOLE_PAGE)
    assert all(a.images == [pages[0].data] for a in answers) and missing == set()


def test_multi_page_answer_keeps_page_order(pdf_bytes):
    from tests.conftest import make_pdf
    pages = render_pdf(make_pdf(pages=2))
    regions = [Region(question_id="Q1", page_number=2, box=Box(x0=0, y0=0, x1=300, y1=300)),
               Region(question_id="Q1", page_number=1, box=Box(x0=0, y0=500, x1=300, y1=900))]
    answers, _ = build_answers(pages, regions, SCHEME, GradeMode.CROP)
    assert next(a for a in answers if a.question_id == "Q1").pages == [1, 2]


def test_render_rejects_garbage():
    import pytest
    with pytest.raises(ValueError):
        render_pdf(b"hello")


def test_box_helpers():
    b = from_normalized([100, 200, 500, 800], width=1000, height=2000)
    assert (b.x0, b.y0, b.x1, b.y1) == (200, 200, 800, 1000)
    c = clamp_box(Box(x0=-50, y0=5, x1=5000, y1=6), width=100, height=100)
    assert c.x0 == 0 and c.x1 == 100 and c.y1 > c.y0


def g(qid, marks, **kw):
    base = {"question_id": qid, "marks": marks, "max_marks": 1, "justification": "j",
            "evidence_quote": "cycle", "confidence": 0.9, "transcription": "a cycle of waiting"}
    return QuestionGrade(**{**base, **kw})


def test_validate_clamps_fills_and_flags():
    out = validate([g("Q1", 9), g("Q1", 1), g("Q9", 1)], SCHEME, not_located={"Q1"})
    assert [x.question_id for x in out] == ["Q1", "Q2"]
    q1, q2 = out
    assert q1.marks == 5 and q1.max_marks == 5 and "marks_clamped" in q1.flags and "not_located" in q1.flags
    assert q2.marks == 0 and not q2.answer_found and q2.confidence == 0 and "missing_from_model" in q2.flags


def test_validate_untraceable_evidence_lowers_confidence():
    out = validate([g("Q1", 2, evidence_quote="something never written"), g("Q2", 1)], SCHEME, set())
    assert "evidence_not_in_answer" in out[0].flags and out[0].confidence <= 0.3
    assert out[1].flags == []


def test_run_with_mock(pdf_bytes):
    result = run(MockEngine(), render_pdf(pdf_bytes), SCHEME, GradeMode.CROP)
    assert result.mode is GradeMode.CROP and len(result.regions) == 2 and len(result.grades) == 2


def test_regions_are_stretched_to_the_next_answer_and_full_width():
    from geu_contracts.engine import Box, PageImage, Region
    from geu_engine.runner import fill_regions
    page = PageImage(page_number=1, width=1000, height=2000, data=b"")
    regions = [Region(question_id="Q2", page_number=1, box=Box(x0=100, y0=900, x1=700, y1=1100)),
               Region(question_id="Q1", page_number=1, box=Box(x0=80, y0=200, x1=900, y1=500))]
    out = {r.question_id: r.box for r in fill_regions(regions, [page])}
    # Q1 now runs down to where Q2 starts (lines the model's box cut off are kept) ...
    assert (out["Q1"].y0, out["Q1"].y1) == (200, 900)
    # ... and the last answer on the page runs to the bottom margin; both span the page width.
    assert out["Q2"].y0 == 900 and out["Q2"].y1 == 1970
    assert out["Q1"].x0 == 20 and out["Q1"].x1 == 980


def test_a_quote_of_list_lines_that_skips_lines_is_still_traceable():
    from geu_engine.runner import quote_in_answer
    read = "A few hyperparameters:\n- n-estimators\n- mean\n- media\n- neighbors\n- k - number of clusters"
    assert quote_in_answer("- n-estimators\n- neighbors\n- k - number of clusters", read)
    assert not quote_in_answer("- learning rate\n- neighbors", read)
    assert not quote_in_answer("batch size", read)
