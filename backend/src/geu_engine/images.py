"""PDF -> page images, and cropping answer regions out of pages."""

import io

import pymupdf
from PIL import Image

from geu_contracts.engine import Box, PageImage

RENDER_DPI = 200          # enough for handwriting; same as Tonmoy et al. (2026) used
MAX_PAGES = 20            # an assignment, not a thesis
CROP_PAD_FRACTION = 0.02  # generous margins: students write past the box edges


def render_pdf(pdf_bytes: bytes, dpi: int = RENDER_DPI) -> list[PageImage]:
    """Render each PDF page to PNG. Raises ValueError for unreadable or oversized files."""
    try:
        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    except Exception as e:  # pymupdf raises several types for corrupt input
        raise ValueError(f"not a readable PDF: {e}") from e
    with doc:
        if doc.page_count == 0:
            raise ValueError("PDF has no pages")
        if doc.page_count > MAX_PAGES:
            raise ValueError(f"PDF has {doc.page_count} pages; the limit is {MAX_PAGES}")
        pages = []
        for i, page in enumerate(doc, start=1):
            pix = page.get_pixmap(dpi=dpi)
            pages.append(PageImage(page_number=i, width=pix.width, height=pix.height,
                                   data=pix.tobytes("png")))
        return pages


def clamp_box(box: Box, width: int, height: int, pad_fraction: float = CROP_PAD_FRACTION) -> Box:
    """Pad a box and clip it to the page. Returns a box of at least 1x1 px."""
    px, py = int(width * pad_fraction), int(height * pad_fraction)
    x0, x1 = sorted((box.x0, box.x1))
    y0, y1 = sorted((box.y0, box.y1))
    x0, y0 = max(0, x0 - px), max(0, y0 - py)
    x1, y1 = min(width, x1 + px), min(height, y1 + py)
    return Box(x0=x0, y0=y0, x1=max(x1, x0 + 1), y1=max(y1, y0 + 1))


def crop(page: PageImage, box: Box) -> bytes:
    """Crop a (padded, clipped) box out of a page and return PNG bytes."""
    b = clamp_box(box, page.width, page.height)
    with Image.open(io.BytesIO(page.data)) as img:
        out = io.BytesIO()
        img.crop((b.x0, b.y0, b.x1, b.y1)).save(out, format="PNG")
        return out.getvalue()


def from_normalized(box_2d: list[int | float], width: int, height: int) -> Box:
    """Convert a [ymin, xmin, ymax, xmax] box on a 0-1000 scale (Gemini's convention) to pixels."""
    if len(box_2d) != 4:
        raise ValueError("box_2d must have 4 numbers")
    ymin, xmin, ymax, xmax = (max(0.0, min(1000.0, float(v))) for v in box_2d)
    return Box(x0=round(xmin / 1000 * width), y0=round(ymin / 1000 * height),
               x1=round(xmax / 1000 * width), y1=round(ymax / 1000 * height))
