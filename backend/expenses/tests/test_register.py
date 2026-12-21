import pytest
from django.db import IntegrityError, transaction

from audit.models import Event
from expenses.models import Expense, ExpenseCategory

URL = "/api/v1/expenses/"


@pytest.mark.parametrize(
    "amount",
    ["NaN", "Infinity", "-0.01", "0", "0.009", "1000000000000.00", "", None, True],
)
def test_invalid_money(staff, payload, amount):
    assert (
        staff.post(URL, dict(payload, amount=amount), format="json").status_code == 400
    )
    assert not Expense.objects.exists() and not ExpenseCategory.objects.exists()


def test_db_constraints(expense):
    with pytest.raises(IntegrityError), transaction.atomic():
        Expense.objects.update(amount=-1)


def test_catalog_and_search(owner, staff, payload):
    url = "/api/v1/expense-categories/"
    assert staff.post(url, {"name": "Utilities"}).status_code == 403
    assert owner.post(url, {"name": "Office  supplies"}).status_code == 201
    assert owner.post(url, {"name": "office supplies"}).status_code == 400
    reply = staff.post(
        URL, dict(payload, category="office supplies", date="BS:2081-01-01")
    )
    assert reply.status_code == 201
    row = reply.json()
    assert row["category"] == "Office supplies" and row["date"] == "2024-04-13"
    assert staff.get(url).json()["count"] == 1
    assert staff.get(URL, {"search": row["expense_code"].lower()}).json()[
        "results"
    ] == [row]


def test_correction_and_archiving(staff, owner, expense):
    detail = f"{URL}{expense['id']}/"
    changes = {
        "amount": "0.01",
        "category": "Transport",
        "payment_method": "Bank  Transfer",
    }
    edited = staff.patch(detail, changes, format="json").json()
    assert edited["expense_code"] == expense["expense_code"]
    assert edited["payment_method"] == "Bank Transfer"
    event = Event.objects.get(action="update")
    assert event.actor.username == "helper"
    assert event.changes == {"before": expense, "after": edited}
    assert staff.delete(detail).status_code == 403
    assert owner.delete(detail).status_code == 204
    assert staff.get(detail).status_code == 404
    assert owner.patch(detail, changes).status_code == 404
    assert staff.get(URL, {"archived": "true"}).status_code == 403
    assert staff.post(detail + "restore/").status_code == 403
    assert owner.post(detail + "restore/").json()["amount"] == "0.01"
    assert owner.post(detail + "restore/").status_code == 404


def test_summary_filters_calendar_and_precision(staff, payload, expense):
    url = URL + "summary/"
    staff.post(URL, dict(payload, category="Food", amount="0.10", date="2024-04-12"))
    staff.post(URL, dict(payload, amount="0.20", date="2023-12-31"))
    ad = staff.get(url).json()
    assert ad == {
        "count": 3,
        "total_npr": "15.50",
        "calendar": "AD",
        "monthly": {"2023-12": "0.20", "2024-04": "15.30"},
        "yearly": {"2023": "0.20", "2024": "15.30"},
        "categories": {"Food": "0.10", "Travel": "15.40"},
        "payment_methods": {"cash": "15.50"},
    }
    bs = staff.get(
        url, {"calendar": "BS", "from": "2024-04-12", "to": "BS:2081-01-01"}
    ).json()
    assert bs["monthly"] == {"2080-12": "0.10", "2081-01": "15.20"}
    assert bs["yearly"] == {"2080": "0.10", "2081": "15.20"}
    assert staff.get(url, {"calendar": "other"}).status_code == 400
    assert staff.get(url, {"archived": "true"}).status_code == 400
    assert (
        staff.get(
            url, {"category": "Travel", "min_amount": "0.20", "max_amount": "0.20"}
        ).json()["total_npr"]
        == "0.20"
    )


def test_summary_pagination_and_archives(staff, owner, payload, expense):
    for _ in range(26):
        assert staff.post(URL, dict(payload, amount="0.01")).status_code == 201
    assert owner.delete(f"{URL}{expense['id']}/").status_code == 204
    page = staff.get(URL).json()
    assert page["count"] == 26 and len(page["results"]) == 25
    assert staff.get(URL + "summary/").json()["total_npr"] == "0.26"


@pytest.mark.parametrize("path", ["", "summary/", "export/?type=xlsx"])
def test_consistent_rejected_filters(owner, path):
    separator = "&" if "?" in path else "?"
    assert owner.get(URL + path + separator + "categry=Taxi").status_code == 400
    assert (
        owner.get(URL + path + separator + "min_amount=1&min_amount=2").status_code
        == 400
    )


def test_empty_summary(owner):
    assert owner.get(URL + "summary/").json() == {
        "count": 0,
        "calendar": "AD",
        "total_npr": "0.00",
        "yearly": {},
        "monthly": {},
        "payment_methods": {},
        "categories": {},
    }
