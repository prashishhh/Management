"""The office letterhead and printable outgoing letters.

The letterhead is an ordinary private document in its own category, so it is
backed up, checked and logged like every other file. The newest current one is used.
"""

import os
from io import BytesIO
from pathlib import Path

import nepali_datetime
from rest_framework.exceptions import ValidationError

from documents.models import Document
from documents.services import decode, verified_bytes

CATEGORY = "Letterhead"
A4 = 210 / 297
# 300 dots per inch on the long side of A4.
PRINT = 3508
# Clear of the header rule and the footer rule on the office's letterhead, in mm.
WITH_LETTERHEAD = {"top": 57, "bottom": 34, "side": 22}
PLAIN = {"top": 25, "bottom": 22, "side": 22}


def current():
    return (
        Document.objects.filter(
            category=CATEGORY,
            archived_at=None,
            employee=None,
            expense=None,
            letter=None,
            income=None,
        )
        .order_by("-pk")
        .first()
    )


def page_image(filename, data):
    from PIL import Image

    image = Image.open(BytesIO(decode(filename, data, 1, PRINT)))
    if abs(image.width / image.height - A4) > 0.02:
        raise ValidationError({"file": "Use a single A4 portrait page."})
    return image


def letter_pdf(letter):
    from fpdf import FPDF

    font = Path(
        os.environ.get(
            "OFFICE_REPORT_FONT", "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"
        )
    )
    if not font.is_file():
        raise ValidationError("Configure OFFICE_REPORT_FONT with a Unicode font.")
    head = current()
    background = page_image(head.filename, verified_bytes(head)) if head else None
    space = WITH_LETTERHEAD if head else PLAIN

    class Page(FPDF):
        def header(self):
            # Runs on every page, before any text.
            if background:
                self.image(background, 0, 0, 210, 297)
            self.set_y(space["top"])

    pdf = Page(format="A4")
    pdf.set_title(letter.reference)
    pdf.add_font("Office", fname=font)
    pdf.set_text_shaping(True)
    pdf.set_margins(space["side"], space["top"], space["side"])
    pdf.set_auto_page_break(True, margin=space["bottom"])
    pdf.set_font("Office", size=11)
    pdf.add_page()
    pdf.set_text_color(23, 23, 23)
    bs = nepali_datetime.date.from_datetime_date(letter.date).isoformat()

    def block(text, gap=0, **options):
        pdf.multi_cell(0, 6, text, new_x="LMARGIN", new_y="NEXT", **options)
        pdf.ln(gap)

    block(f"Ref: {letter.reference}")
    block(f"Date: {letter.date.isoformat()} ({bs} BS)", 6)
    block(f"To,\n{letter.party}", 6)
    # The Unicode font has no bold file, so thicken its outline instead.
    with pdf.local_context(text_mode="FILL_STROKE", line_width=0.08):
        pdf.set_draw_color(23, 23, 23)
        block(f"Subject: {letter.subject}", 5)
    for line in letter.body.replace("\r\n", "\n").split("\n"):
        if line.strip():
            block(line, align="L")
        else:
            pdf.ln(4)
    return bytes(pdf.output())
