import pymupdf
import pytest


def make_pdf(pages: int = 1, text: str = "Q1 a deadlock is a cycle of waiting processes") -> bytes:
    """A small real PDF with typed text, standing in for a scanned script in tests."""
    doc = pymupdf.open()
    for i in range(pages):
        page = doc.new_page(width=595, height=842)  # A4 in points
        page.insert_text((72, 100), f"{text} (page {i + 1})", fontsize=14)
        page.insert_text((72, 400), "Q2 paging splits memory into fixed size frames", fontsize=14)
    data = doc.tobytes()
    doc.close()
    return data


@pytest.fixture
def pdf_bytes() -> bytes:
    return make_pdf()


def fake_drafter(points=("Drafted point (5 marks)",), calls=None):
    """A drafter factory for create_app: answers every question id Q1..Q9 without a network call."""
    def factory():
        def call_json(contents, schema):
            if calls is not None:
                calls.append(contents[0])
            return schema.model_validate(
                {"questions": [{"question_id": f"Q{i}", "key_points": list(points)} for i in range(1, 10)]})
        return call_json
    return factory
