from io import BytesIO
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import pytest
from pypdf import PdfReader

URL = "/api/v1/expenses/"


@pytest.mark.parametrize("kind", ["xlsx", "pdf"])
def test_owner_export_only(staff, kind):
    assert staff.get(URL + "export/", {"type": kind}).status_code == 403


def test_excel_matches_filtered_rows_and_literal_text(owner, staff, expense, payload):
    staff.post(
        URL,
        dict(
            payload, category="Travel", title="=1+2", description="नेपाली", amount="0.10"
        ),
    )
    staff.post(URL, dict(payload, category="Other", title="Filtered out"))
    result = owner.get(URL + "export/", {"type": "xlsx", "category": "Travel"})
    assert result.status_code == 200
    with ZipFile(BytesIO(result.content)) as archive:
        sheet = ET.fromstring(archive.read("xl/worksheets/sheet1.xml"))
        assert not sheet.findall(".//{*}f")
        text = " ".join(sheet.itertext())
        assert "=1+2" in text and "नेपाली" in text and "Filtered out" not in text
        assert sheet.find(".//{*}c[@r='I4']/{*}v").text == "15.30"


def test_pdf_totals_and_archives(owner, expense, payload):
    owner.delete(f"{URL}{expense['id']}/")
    owner.post(
        URL, dict(payload, title="Office rent", vendor="काठमाडौं", amount="4000.25")
    )
    result = owner.get(URL + "export/", {"type": "pdf"})
    assert result.status_code == 200
    reader = PdfReader(BytesIO(result.content))
    text = reader.pages[0].extract_text()
    assert "Office rent" in text and "Taxi" not in text
    assert "Total NPR 4,000.25" in text


def test_invalid_export(owner):
    assert owner.get(URL + "export/", {"type": "other"}).status_code == 400
    assert (
        owner.get(URL + "export/", {"type": "xlsx", "archived": "true"}).status_code
        == 400
    )


def test_empty_pdf(owner):
    result = owner.get(URL + "export/", {"type": "pdf"})
    assert result.status_code == 200
    assert (
        "Total NPR 0.00" in PdfReader(BytesIO(result.content)).pages[0].extract_text()
    )


def test_pdf_spans_pages(owner, payload):
    for _ in range(27):
        owner.post(URL, dict(payload, amount="1.01"))
    result = owner.get(URL + "export/", {"type": "pdf"})
    pages = PdfReader(BytesIO(result.content)).pages
    assert len(pages) >= 2
    assert "Total NPR 27.27" in pages[-1].extract_text()
    assert sum(page.extract_text().count("Taxi") for page in pages) == 27
