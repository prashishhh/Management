import pytest
from django.utils.timezone import localdate

from audit.models import Event
from expenses.models import Expense, ExpenseCategory

URL = "/api/v1/expenses/"


@pytest.mark.parametrize(
    "changes",
    [
        {},
        {"ammount": "200"},
        {"id": 1},
        {"archived_at": "2024-01-01"},
        {"date_bs": "2081-01-01"},
        {"currency": "USD", "amount": "90"},
    ],
)
def test_reject_unknown_or_read_only_fields(staff, expense, changes):
    path = f"{URL}{expense['id']}/"
    before = Event.objects.count()
    assert staff.patch(path, changes, format="json").status_code == 400
    assert staff.get(path).json() == expense
    assert Event.objects.count() == before


@pytest.mark.parametrize(
    "params",
    [
        {"from": "2025-01-01", "to": "2024-01-01"},
        {"min_amount": "20", "max_amount": "10"},
        {"archived": "wrong"},
        {"has_receipt": "invalid"},
    ],
)
def test_invalid_ranges_and_flags(staff, expense, params):
    assert staff.get(URL, params).status_code == 400


@pytest.mark.parametrize(
    "filters",
    [{"category": "travel"}, {"payment_method": "cash"}, {"search": "transfer"}],
)
def test_filter_matches(staff, expense, filters):
    assert staff.get(URL, filters).json()["count"] == 1


@pytest.mark.parametrize(
    "filters",
    [
        {"vendor": "Unknown"},
        {"min_amount": "15.21"},
        {"max_amount": "15.19"},
        {"has_receipt": "true"},
    ],
)
def test_filter_excludes(staff, expense, filters):
    assert staff.get(URL, filters).json()["count"] == 0


def test_detail_independent_of_filters(staff, expense):
    assert staff.get(f"{URL}{expense['id']}/", {"category": "Other"}).status_code == 200


def test_exact_dashboard(staff, payload):
    payload["category"] = ExpenseCategory.objects.create(name=payload["category"])
    Expense.objects.bulk_create(
        [
            Expense(**dict(payload, date=localdate(), amount="999999999999.99"))
            for _ in range(11)
        ]
    )
    assert staff.get("/api/v1/dashboard/").json()["month_npr"] == "10999999999999.89"
