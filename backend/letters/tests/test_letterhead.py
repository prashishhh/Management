from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from fpdf import FPDF
from pypdf import PdfReader

from audit.models import Event
from documents.models import Document

URL = "/api/v1/letters/"
HEAD = URL + "letterhead/"
DATA = {
    "direction": "OUT",
    "date": "2024-04-13",
    "subject": "Quotation कोटेसन",
    "party": "Himal Traders",
    "body": "Dear Sir,\n\nPlease find our offer.\n\nRegards,\nOffice",
}


@pytest.fixture(autouse=True)
def isolated_files(tmp_path, settings):
    settings.MEDIA_ROOT = tmp_path


def sheet(size="A4", orientation="portrait"):
    pdf = FPDF(format=size, orientation=orientation)
    pdf.add_page()
    pdf.set_fill_color(0, 81, 139)
    pdf.rect(0, 0, pdf.w, 20, "F")
    return SimpleUploadedFile("head.pdf", bytes(pdf.output()))


def pages(response):
    assert response.status_code == 200, response.content
    return PdfReader(BytesIO(response.content)).pages


def test_letterhead_is_behind_every_page(owner, staff):
    letter = staff.post(URL, DATA, format="json").json()
    path = f"{URL}{letter['id']}/"
    plain = pages(staff.get(path + "pdf/"))
    assert len(plain) == 1 and not plain[0].images
    text = plain[0].extract_text()
    assert letter["reference"] in text and "2081-01-01 BS" in text
    assert "Himal Traders" in text and "Please find our offer." in text

    assert owner.get(HEAD).json() == {"letterhead": None}
    assert owner.post(HEAD, {"file": sheet()}).status_code == 201
    long = "\n".join(f"Line {n}" for n in range(90))
    assert staff.patch(path, {"body": long}, format="json").status_code == 200
    result = pages(staff.get(path + "pdf/"))
    assert len(result) >= 3
    heights = []
    for page in result:
        assert len(page.images) == 1

        def visit(text, cm, tm, font, size):
            if text.strip():
                heights.append((cm[5] + tm[5]) / 72 * 25.4)

        page.extract_text(visitor_text=visit)
    # Text stays between the header and footer, measured from the bottom edge.
    assert min(heights) > 31 and max(heights) < 297 - 52
    assert Event.objects.filter(resource="letters.letter", action="export").count() == 2


def test_only_the_owner_manages_the_letterhead(owner, staff):
    assert staff.get(HEAD).status_code == 403
    assert staff.post(HEAD, {"file": sheet()}).status_code == 403
    assert staff.delete(HEAD).status_code == 403
    first = owner.post(HEAD, {"file": sheet()}).json()["letterhead"]
    second = owner.post(HEAD, {"file": sheet()}).json()["letterhead"]
    assert Document.objects.get(pk=first["id"]).archived_at
    assert owner.get(HEAD).json()["letterhead"]["id"] == second["id"]
    assert staff.get(f"/api/v1/documents/{second['id']}/").status_code == 404
    assert owner.delete(HEAD).status_code == 204
    assert owner.get(HEAD).json() == {"letterhead": None}
    assert owner.get("/api/v1/audit/integrity/").json()["issues"] == []


def test_wrong_page_shapes_keep_the_current_letterhead(owner):
    kept = owner.post(HEAD, {"file": sheet()}).json()["letterhead"]["id"]
    for bad in (
        sheet(orientation="landscape"),
        sheet((210, 210)),
        SimpleUploadedFile("slide.pptx", b"PK"),
    ):
        assert owner.post(HEAD, {"file": bad}).status_code == 400
    assert owner.get(HEAD).json()["letterhead"]["id"] == kept
    assert Document.objects.count() == 1


def test_letter_text_is_outgoing_only_and_fixed_once_sent(staff):
    incoming = dict(DATA, direction="IN")
    assert staff.post(URL, incoming, format="json").status_code == 400
    received = staff.post(URL, dict(incoming, body=""), format="json").json()
    assert staff.get(f"{URL}{received['id']}/pdf/").status_code == 400
    path = f"{URL}{staff.post(URL, DATA, format='json').json()['id']}/"
    assert staff.patch(path, {"status": "Sent"}, format="json").status_code == 200
    assert staff.patch(path, {"body": "Other"}, format="json").status_code == 400
    assert staff.get(path + "pdf/").status_code == 200
