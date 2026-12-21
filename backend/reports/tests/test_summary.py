from io import BytesIO
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import pytest
from pypdf import PdfReader
from rest_framework.test import APIClient

SUMMARY = "/api/v1/reports/summary/"
EXPORT = "/api/v1/reports/export/"


@pytest.mark.parametrize("url", [SUMMARY, EXPORT + "?type=xlsx", EXPORT + "?type=pdf"])
def test_owner_only(staff, url):
    assert APIClient().get(url).status_code == 403
    assert staff.get(url).status_code == 403


@pytest.mark.parametrize(
    "query",
    [
        "from=2024-01-01",
        "to=2024-01-01",
        "from=2024-04-14&to=2024-04-13",
        "calendar=unknown",
        "calendar=AD&calendar=BS",
        "from=bad&to=2024-04-13",
        "employee=1",
    ],
)
def test_invalid_report(owner, query):
    assert owner.get(SUMMARY + "?" + query).status_code == 400
    assert owner.get(EXPORT + "?type=xlsx&" + query).status_code == 400


def test_owner_report(owner, today, employee, add_expense):
    add_expense("50.10")
    add_expense("5.01", "2024-04-12")
    add_expense("99.99", "2024-04-15")
    old = add_expense("20")
    owner.delete(f"/api/v1/expenses/{old['id']}/")
    for kind in ("rate", "payment", "advance", "deduction"):
        assert (
            owner.post(
                "/api/v1/payroll/",
                {
                    "employee": employee["id"],
                    "kind": kind,
                    "date": "2024-04-13",
                    "amount": "100.99",
                },
            ).status_code
            == 201
        )
    assert (
        owner.post(
            "/api/v1/employee-leaves/",
            {
                "employee": employee["id"],
                "category": "Annual",
                "start_on": "2024-04-14",
                "end_on": "2024-04-20",
            },
        ).status_code
        == 201
    )
    for direction in ("IN", "OUT"):
        assert (
            owner.post(
                "/api/v1/letters/",
                {
                    "direction": direction,
                    "date": "2024-04-13",
                    "party": "A",
                    "subject": "Test",
                },
            ).status_code
            == 201
        )
    report = owner.get(SUMMARY, {"calendar": "BS"}).json()
    assert (report["from"], report["to"]) == ("2024-04-13", "2024-04-14")
    assert report["expenses"]["total_npr"] == "50.10"
    assert report["payroll_npr"] == {
        "payment": "100.99",
        "advance": "100.99",
        "deduction": "100.99",
    }
    assert report["employees"] == {"joined": 1, "departed": 0}
    assert report["letters"] == {
        "count": 2,
        "direction": {"IN": 1, "OUT": 1},
        "status": {"Received": 1, "Draft": 1},
    }
    assert report["leave_requests"] == {"pending": 1}
    assert owner.get(SUMMARY).json()["expenses"]["total_npr"] == "55.11"
    assert (
        owner.get(SUMMARY, {"from": "BS:2081-01-01", "to": "2024-04-13"}).json()[
            "expenses"
        ]["count"]
        == 1
    )


def test_export_contents(owner, add_expense, today):
    add_expense("256.13", category="=1+2")
    add_expense("1.12", category="कार्यालय")
    add_expense("120.00", "2024-01-01", category="Excluded")
    assert owner.get(EXPORT).status_code == 400
    xlsx = owner.get(EXPORT, {"type": "xlsx"})
    with ZipFile(BytesIO(xlsx.content)) as book:
        sheet = ET.fromstring(book.read("xl/worksheets/sheet1.xml"))
        assert not sheet.findall(".//{*}f")
        strings = ET.fromstring(book.read("xl/sharedStrings.xml"))
        text = " ".join(strings.itertext())
        assert "Excluded" not in text and "कार्यालय" in text and "=1+2" in text
        assert "257.25" in list(sheet.itertext())
    pdf = owner.get(EXPORT, {"type": "pdf"})
    text = PdfReader(BytesIO(pdf.content)).pages[0].extract_text()
    assert "257.25" in text and "Excluded" not in text


def test_empty_report(owner):
    report = owner.get(SUMMARY).json()
    assert report["expenses"]["total_npr"] == "0.00"
    assert report["payroll_npr"]["payment"] == "0.00"
    assert report["letters"]["count"] == 0


def test_kathmandu_upload_boundary(owner):
    from datetime import UTC, datetime

    from documents.models import Document

    for minute in (14, 15):
        doc = Document.objects.create(
            title="Scan", category="Report", file="documents/example"
        )
        doc.created_at = datetime(2024, 4, 12, 18, minute, tzinfo=UTC)
        doc.save(update_fields=["created_at"])
    data = owner.get(SUMMARY, {"from": "2024-04-13", "to": "2024-04-13"}).json()
    assert data["documents"] == {"count": 1, "categories": {"Report": 1}}
