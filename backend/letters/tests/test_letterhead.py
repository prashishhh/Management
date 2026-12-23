import re
from io import BytesIO
from zipfile import ZipFile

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


def test_exports_use_the_letterhead_and_company_details(owner):
    for number in range(60):
        entry = {
            "date": "2024-04-13",
            "title": f"Entry {number}",
            "category": "Rent",
            "amount": "10.00",
            "payment_method": "Cash",
        }
        assert owner.post("/api/v1/expenses/", entry, format="json").status_code == 201
    period = "&from=2024-04-01&to=2024-04-30"
    paths = ("expenses/export/?type=", "income/export/?type=", "reports/export/?type=")

    def export(path, kind):
        extra = period if path.startswith("reports") else ""
        return owner.get(f"/api/v1/{path}{kind}{extra}")

    def first_cells(response):
        """The first column of the first five rows, and the sheet's XML."""
        assert response.status_code == 200, response.content
        with ZipFile(BytesIO(response.content)) as book:
            xml = book.read("xl/worksheets/sheet1.xml").decode()
            shared = []
            if "xl/sharedStrings.xml" in book.namelist():
                source = book.read("xl/sharedStrings.xml").decode()
                shared = re.findall(r"<t[^>]*>(.*?)</t>", source, re.S)
        cells = {}
        for row, kind, value in re.findall(
            r'<c r="A(\d)"[^>]*?t="(s|inlineStr)"[^>]*>(?:<v>|<is><t[^>]*>)(.*?)<', xml
        ):
            cells[int(row)] = shared[int(value)] if kind == "s" else value
        return [cells.get(row) for row in range(1, 6)], xml

    plain, _ = first_cells(export(paths[0], "xlsx"))
    assert plain[0] == "Expense ID"
    assert pages(export(paths[0], "pdf"))[0].mediabox.width > 800

    head = owner.post(HEAD, {"file": sheet()}).json()["letterhead"]
    # A letterhead without details leaves Excel files as they were.
    assert first_cells(export(paths[0], "xlsx"))[0] == plain
    details = "Sample Company\nReg. No. 1\n\n=1+1"
    url = f"/api/v1/documents/{head['id']}/"
    assert owner.patch(url, {"description": details}, format="json").status_code == 200
    for path in paths:
        for page in pages(export(path, "pdf")):
            assert len(page.images) == 1
            assert page.mediabox.width < page.mediabox.height
        cells, xml = first_cells(export(path, "xlsx"))
        assert cells[:4] == ["Sample Company", "Reg. No. 1", "=1+1", None]
        assert "<f>" not in xml
    cells, xml = first_cells(export(paths[0], "xlsx"))
    assert cells[4] == "Expense ID" and '<autoFilter ref="A5:J65"' in xml
    assert len(pages(export(paths[0], "pdf"))) > 1

    # Replacing the page keeps the details.
    second = owner.post(HEAD, {"file": sheet()}).json()["letterhead"]
    assert second["description"] == details
