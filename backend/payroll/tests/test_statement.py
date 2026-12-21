import pytest

from audit.models import Event
from payroll.models import PayrollEntry

URL = "/api/v1/payroll/"
REPORT = URL + "statement/"


@pytest.fixture
def enter(owner, employee):
    def add(kind, amount, date="2024-05-01", **kwargs):
        response = owner.post(
            URL,
            {
                "employee": employee["id"],
                "kind": kind,
                "date": date,
                "amount": amount,
                **kwargs,
            },
            format="json",
        )
        assert response.status_code == 201, response.content
        return response.json()

    return add


@pytest.fixture
def query(employee):
    return {"month": "2024-05", "employee": employee["id"]}


def test_exact_net_backpay_and_reversal(owner, enter, query):
    enter("rate", "43000.51")
    enter("rate", "46000.00", "2024-06-01")
    advance = enter("advance", "1000.01")
    deduction = enter("deduction", "500.10")
    payment = enter("payment", "41000.20", "2024-06-01", period_on="2024-05-31")
    assert owner.get(REPORT, query).json() == {
        "employee": query["employee"],
        "start": "2024-05-01",
        "end": "2024-05-31",
        "basis": "full_month",
        "gross_npr": "43000.51",
        "net_npr": "41500.40",
        "paid_npr": "41000.20",
        "advances_npr": "1000.01",
        "deductions_npr": "500.10",
        "balance_npr": "500.20",
        "entry_ids": [advance["id"], deduction["id"], payment["id"]],
    }
    assert (
        owner.get(REPORT, dict(query, month="2024-06")).json()["balance_npr"]
        == "46000.00"
    )
    detail = f"{URL}{payment['id']}/"
    assert owner.delete(detail).status_code == 204
    assert owner.get(REPORT, query).json()["balance_npr"] == "41500.40"
    assert owner.post(detail + "restore/").status_code == 200
    assert owner.get(REPORT, query).json()["balance_npr"] == "500.20"
    assert Event.objects.filter(resource="payroll.payrollentry").count() == 7


def test_missing_and_conflicting_history(owner, enter, query):
    enter("payment", "5")
    result = owner.get(REPORT, query).json()
    assert result["balance_npr"] is None and result["basis"] == "missing_rate"
    enter("rate", "150")
    PayrollEntry.objects.create(
        employee_id=query["employee"],
        date="2024-05-01",
        period_on="2024-05-01",
        kind="rate",
        amount="250",
    )
    result = owner.get(REPORT, query).json()
    assert result["gross_npr"] is None and result["basis"] == "conflicting_rates"


def test_prorate_requires_opt_in(owner, enter, query):
    enter("rate", "31000.00")
    enter("rate", "62000.00", "2024-05-16")
    result = owner.get(REPORT, query).json()
    assert result["gross_npr"] is None and result["basis"] == "proration_required"
    assert (
        owner.get(REPORT, dict(query, prorate="calendar")).json()["gross_npr"]
        == "47000.00"
    )
    assert (
        owner.get(REPORT, dict(query, month="2024-06")).json()["gross_npr"]
        == "62000.00"
    )


def test_partial_month_and_bs(owner, enter, query):
    enter("rate", "30000", "BS:2081-01-01")
    enter("payment", "13000", "BS:2081-01-15")
    bs = owner.get(REPORT, dict(query, month="BS:2081-01")).json()
    assert bs["start"] == "2024-04-13" and bs["end"] == "2024-05-13"
    assert bs["balance_npr"] == "17000.00"
    april = owner.get(REPORT, dict(query, month="2024-04", prorate="calendar")).json()
    assert april["balance_npr"] == "5000.00"
    march = owner.get(REPORT, dict(query, month="2024-03")).json()
    assert march["basis"] == "outside_employment" and march["gross_npr"] is None


def test_separate_employees(owner, enter, query):
    other = owner.post(
        "/api/v1/employees/",
        {
            "full_name": "Second",
            "department": "Sales",
            "designation": "Staff",
            "joined_on": "2024-02-01",
        },
    ).json()
    owner.post(
        URL,
        {
            "kind": "rate",
            "amount": "30.00",
            "employee": other["id"],
            "date": "2024-05-01",
        },
    )
    enter("rate", "5000.00")
    enter("payment", "5000.25")
    assert owner.get(REPORT, query).json()["balance_npr"] == "-0.25"
    assert (
        owner.get(REPORT, dict(query, employee=other["id"])).json()["balance_npr"]
        == "30.00"
    )
    assert (
        owner.get(
            URL,
            {"employee": query["employee"], "from": "BS:2081-01-01", "kind": "rate"},
        ).json()["count"]
        == 1
    )


@pytest.mark.parametrize(
    "params",
    [
        {"month": "BS:2081-13"},
        {"month": "1800-01"},
        {"month": "2025-02-10"},
        {"employee": 9999},
        {"month": "2024-13"},
        {"prorate": "yes"},
        {"from": "2024-05-04"},
    ],
)
def test_bad_statement_parameters(owner, query, params):
    assert owner.get(REPORT, {**query, **params}).status_code == 400


def test_permissions_and_immutability(staff, owner, enter, query):
    entry = enter("rate", "120")
    detail = f"{URL}{entry['id']}/"
    assert staff.get(REPORT, query).status_code == 403
    assert staff.get(detail).status_code == 403
    assert staff.post(URL, entry, format="json").status_code == 403
    assert staff.delete(detail).status_code == 403
    assert owner.patch(detail, {"amount": "99"}).status_code == 405
    assert owner.put(detail, entry, format="json").status_code == 405
    assert owner.get(detail).json() == entry
