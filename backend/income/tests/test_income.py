from datetime import date
from io import BytesIO
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from pypdf import PdfReader
from rest_framework.test import APIClient

from audit.models import Event
from core.testing_files import pdf_bytes
from documents.models import Document

BASE = "/api/v1/income/"


@pytest.fixture(autouse=True)
def isolated_files(tmp_path, settings):
    settings.MEDIA_ROOT = tmp_path


@pytest.fixture
def add(owner):
    def create(amount="1500.50", **fields):
        result = owner.post(
            BASE,
            {
                "source": "Himal Traders",
                "date": "2024-04-13",
                "amount": amount,
                "category": "Services",
                "payment_method": "Bank transfer",
                "reference": "INV-9",
                "notes": "First instalment",
                **fields,
            },
            format="json",
        )
        assert result.status_code == 201, result.content
        return result.json()

    return create


def upload(name="slip.pdf"):
    return SimpleUploadedFile(name, pdf_bytes())


def test_income_is_owner_only(owner, staff, add):
    row = add()
    files = owner.post(f"{BASE}{row['id']}/attachments/", {"files": [upload()]})
    assert files.status_code == 201, files.content
    doc = files.json()[0]
    paths = (
        "income/",
        f"income/{row['id']}/",
        "income/summary/",
        "income/export/?type=pdf",
        "income-categories/",
    )
    for client in (staff, APIClient()):
        for path in paths:
            assert client.get("/api/v1/" + path).status_code == 403
        assert client.post(BASE, {}, format="json").status_code == 403
        assert client.delete(f"{BASE}{row['id']}/").status_code == 403
        assert client.post(f"{BASE}{row['id']}/restore/").status_code == 403
        assert (
            client.post(
                f"{BASE}{row['id']}/attachments/", {"files": [upload()]}
            ).status_code
            == 403
        )
    # A staff member cannot see, open or add files through Documents either.
    assert staff.get("/api/v1/documents/").json()["count"] == 0
    assert staff.get(f"/api/v1/documents/{doc['id']}/download/").status_code == 404
    linked = {"title": "A", "category": "B", "income": row["id"], "file": upload()}
    assert staff.post("/api/v1/documents/", linked).status_code == 403
    dashboard = staff.get("/api/v1/dashboard/").json()
    assert "income" not in dashboard


def test_create_edit_archive_and_history(owner, add):
    row = add(date="BS:2081-01-01", category=" services  ")
    assert row["income_code"] == "INC-00001"
    assert (row["date"], row["date_bs"]) == ("2024-04-13", "2081-01-01")
    assert add(category="SERVICES")["category"] == "services"
    url = f"{BASE}{row['id']}/"
    assert owner.patch(url, {"amount": "0"}, format="json").status_code == 400
    changed = owner.patch(url, {"amount": "20.25"}, format="json")
    assert changed.json()["amount"] == "20.25"
    assert owner.delete(url).status_code == 204
    assert owner.get(BASE + "summary/").json()["total_npr"] == "1500.50"
    assert owner.get(BASE + "?archived=true").json()["count"] == 1
    assert owner.post(url + "restore/").status_code == 200
    history = Event.objects.filter(resource="income.income", record_id=row["id"])
    assert list(history.order_by("id").values_list("action", flat=True)) == [
        "create",
        "update",
        "archive",
        "restore",
    ]
    check = owner.get("/api/v1/audit/integrity/").json()
    assert check["issues"] == [] and check["records_checked"] == 2


def test_attachments_are_all_or_nothing(owner, add, tmp_path):
    row = add()
    url = f"{BASE}{row['id']}/attachments/"
    bad = SimpleUploadedFile("bad.png", b"not an image")
    assert owner.post(url, {"files": [upload(), bad]}).status_code == 400
    assert not Document.objects.exists()
    result = owner.post(url, {"files": [upload("a.pdf"), upload("b.pdf")]})
    assert [d["income"] for d in result.json()] == [row["id"]] * 2
    assert owner.get(f"{BASE}{row['id']}/").json()["attachment_count"] == 2
    assert owner.get(f"/api/v1/documents/?income={row['id']}").json()["count"] == 2
    both = {
        "title": "A",
        "category": "B",
        "income": row["id"],
        "expense": 1,
        "file": upload(),
    }
    assert owner.post("/api/v1/documents/", both).status_code == 400


def test_search_filters_pages_and_totals(owner, add):
    first = add("100.10")
    add("0.20", source="Everest Cafe", payment_method="Cash", date="2024-05-01")
    owner.post(f"{BASE}{first['id']}/attachments/", {"files": [upload()]})
    for query, count in (
        ("search=INC-00001", 1),
        ("search=INV-9", 2),
        ("search=everest", 1),
        ("source=himal", 1),
        ("payment_method=cash", 1),
        ("category=services", 2),
        ("has_attachment=true", 1),
        ("has_attachment=false", 1),
        ("min_amount=1&max_amount=200", 1),
        ("from=BS:2081-01-01&to=2024-04-13", 1),
    ):
        assert owner.get(BASE + "?" + query).json()["count"] == count, query
    for query in ("vendor=a", "has_receipt=true", "from=2024-05-01&to=2024-04-01"):
        assert owner.get(BASE + "?" + query).status_code == 400, query
    # Expense filters keep rejecting the income names.
    assert owner.get("/api/v1/expenses/?source=a").status_code == 400
    total = owner.get(BASE + "summary/").json()
    assert (total["count"], total["total_npr"]) == (2, "100.30")
    assert total["payment_methods"] == {"bank transfer": "100.10", "cash": "0.20"}
    for _ in range(24):
        add("1")
    page = owner.get(BASE + "?page=2").json()
    assert page["count"] == 26 and len(page["results"]) == 1


def test_exports(owner, add):
    add("256.13", source="=1+2", notes="कार्यालय")
    xlsx = owner.get(BASE + "export/?type=xlsx")
    assert 'filename="income.xlsx"' in xlsx["Content-Disposition"]
    with ZipFile(BytesIO(xlsx.content)) as book:
        sheet = ET.fromstring(book.read("xl/worksheets/sheet1.xml"))
        assert not sheet.findall(".//{*}f")
        text = " ".join(sheet.itertext())
        assert "Received from" in text and "=1+2" in text and "कार्यालय" in text
        assert "INV-9" in text and "256.13" in text
    pdf = owner.get(BASE + "export/?type=pdf")
    text = PdfReader(BytesIO(pdf.content)).pages[0].extract_text()
    assert "Income register" in text and "256.13" in text
    assert Event.objects.filter(resource="reports.income", action="export").count() == 2


def test_dashboard_and_report_show_net(owner, staff, add, monkeypatch):
    monkeypatch.setattr("django.utils.timezone.localdate", lambda: date(2024, 4, 14))
    add("100.10")
    add("50.00", date="2024-01-02")
    add("999.00", date="2024-05-02")
    spent = {
        "title": "Rent",
        "category": "Office",
        "amount": "120.30",
        "date": "2024-04-13",
        "payment_method": "Cash",
    }
    assert staff.post("/api/v1/expenses/", spent).status_code == 201
    assert owner.get("/api/v1/dashboard/").json()["income"] == {
        "month_npr": "100.10",
        "year_npr": "150.10",
        "net_month_npr": "-20.20",
        "net_year_npr": "29.80",
    }
    report = owner.get("/api/v1/reports/summary/").json()
    assert report["income"]["total_npr"] == "100.10"
    assert report["net_npr"] == "-20.20"
    xlsx = owner.get("/api/v1/reports/export/?type=xlsx")
    with ZipFile(BytesIO(xlsx.content)) as book:
        strings = " ".join(ET.fromstring(book.read("xl/sharedStrings.xml")).itertext())
        assert "Income less expenses (NPR)" in strings
        assert "-20.2" in " ".join(
            ET.fromstring(book.read("xl/worksheets/sheet1.xml")).itertext()
        )
    pdf = owner.get("/api/v1/reports/export/?type=pdf")
    assert "-20.20" in PdfReader(BytesIO(pdf.content)).pages[0].extract_text()
