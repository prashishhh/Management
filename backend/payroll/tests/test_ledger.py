import pytest

from payroll.models import PayrollEntry

URL = "/api/v1/payroll/"


@pytest.fixture
def data(employee):
    return {
        "employee": employee["id"],
        "kind": "rate",
        "amount": "30000.00",
        "date": "2024-05-01",
    }


@pytest.mark.parametrize(
    "change",
    [
        {"date": "2023-01-01"},
        {"amount": "0"},
        {"amount": "0.001"},
        {"amount": "NaN"},
        {"kind": "other"},
        {"archived_at": "2025-01-01"},
        {"salary": "300"},
        {"period_on": "2024-05-02"},
    ],
)
def test_invalid_entry(owner, data, change):
    assert owner.post(URL, dict(data, **change), format="json").status_code == 400
    assert not PayrollEntry.objects.exists()


def test_rates_and_restore_conflict(owner, data):
    first = owner.post(URL, data).json()
    path = f"{URL}{first['id']}/"
    assert owner.post(URL, dict(data, amount="50000")).status_code == 400
    assert owner.delete(path).status_code == 204
    replacement = owner.post(URL, dict(data, amount="50000")).json()
    assert owner.post(path + "restore/").status_code == 400
    assert owner.delete(f"{URL}{replacement['id']}/").status_code == 204
    assert owner.post(path + "restore/").status_code == 200


def test_payment_replay(owner, data):
    data.update(kind="payment", reference="Tx-12")
    assert owner.post(URL, data).status_code == 201
    assert (
        owner.post(URL, dict(data, reference="tx-12", amount="100")).status_code == 400
    )
    assert owner.post(URL, dict(data, reference="Tx-13")).status_code == 201
    assert owner.get(URL, {"search": "tx-13"}).json()["count"] == 1


def test_employment_period(owner, data):
    employee = f"/api/v1/employees/{data['employee']}/"
    assert owner.post(URL, data).status_code == 201
    assert owner.patch(employee, {"joined_on": "2024-05-02"}).status_code == 400
    assert (
        owner.patch(employee, {"active": False, "left_on": "2024-05-20"}).status_code
        == 200
    )
    assert (
        owner.post(URL, dict(data, kind="advance", date="2024-06-01")).status_code
        == 400
    )
    assert (
        owner.post(
            URL, dict(data, kind="payment", date="2024-06-01", period_on="2024-05-18")
        ).status_code
        == 201
    )
    assert owner.delete(employee).status_code == 204
    assert owner.post(URL, dict(data, kind="payment")).status_code == 400
    assert owner.get(URL, {"employee": data["employee"]}).json()["count"] == 2
