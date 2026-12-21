from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile

from core.testing_files import pdf_bytes

URL = "/api/v1/dashboard/"


def test_future_entries_not_counted(owner, add_expense, today):
    day = today
    add_expense("100", str(day + timedelta(days=1)))
    assert owner.get(URL).json()["year_npr"] == "0.00"


def test_dashboard_boundaries(owner, staff, add_expense, today):
    for amount, day in [
        ("0.01", "2024-04-12"),
        ("123.40", "2024-04-13"),
        ("0.10", "2024-04-14"),
        ("300", "2024-04-15"),
        ("5", "2024-01-01"),
    ]:
        add_expense(amount, day)
    old = add_expense("111")
    owner.delete(f"/api/v1/expenses/{old['id']}/")
    result = staff.get(URL).json()
    assert result["month_npr"] == "123.51" and result["year_npr"] == "128.51"
    bs = staff.get(URL, {"calendar": "BS"}).json()
    assert bs["date_bs"] == "2081-01-02"
    assert bs["month_npr"] == bs["year_npr"] == "123.50"
    assert len(result["recent_expenses"]) == 4
    assert result["recent_expenses"][0]["amount"] == "0.10"


def test_document_and_payment_privacy(owner, staff, employee, today, add_expense):
    expense = add_expense("1")
    for link, name in [
        ({"employee": employee["id"]}, "Contract"),
        ({"expense": expense["id"]}, "Receipt"),
        ({}, "Private"),
    ]:
        result = owner.post(
            "/api/v1/documents/",
            dict(
                link,
                title=name,
                category="Sample",
                file=SimpleUploadedFile("a.pdf", pdf_bytes()),
            ),
        )
        assert result.status_code == 201
    assert (
        owner.post(
            "/api/v1/payroll/",
            {
                "kind": "payment",
                "date": "2024-04-20",
                "amount": "125.50",
                "employee": employee["id"],
            },
        ).status_code
        == 201
    )
    output = staff.get(URL).json()
    assert [row["title"] for row in output["recent_documents"]] == ["Receipt"]
    assert "upcoming_payments" not in output and "backup" not in output
    private = owner.get(URL).json()
    assert private["upcoming_payments"][0]["amount"] == "125.50"
    assert private["backup"]["status"] == "not_configured"
    assert len(private["recent_documents"]) == 3
    owner.delete(f"/api/v1/expenses/{expense['id']}/")
    assert not staff.get(URL).json()["recent_documents"]


def test_bad_dashboard_params(staff):
    for query in ("calendar=XX", "calendar=AD&calendar=BS", "from=2024-01-01"):
        assert staff.get(URL + "?" + query).status_code == 400


def test_recent_limit_and_future_letters(owner, staff, today):
    url = "/api/v1/letters/"
    for day in range(9, 16):
        result = owner.post(
            url,
            {
                "direction": "OUT",
                "party": "Company",
                "subject": str(day),
                "date": f"2024-04-{day:02d}",
            },
        )
        assert result.status_code == 201
    result = staff.get(URL).json()
    assert result["letters"] == 6
    assert [item["subject"] for item in result["recent_letters"]] == [
        "14",
        "13",
        "12",
        "11",
        "10",
    ]
