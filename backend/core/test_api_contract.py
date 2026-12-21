"""Cross-feature checks for form and JSON clients."""

import pytest

from audit.models import Event

BASE = "/api/v1/"


@pytest.mark.parametrize(
    ("route", "payload"),
    [
        ("payroll", {"date": "2024-05-01", "kind": "payment", "amount": "900"}),
        (
            "employee-leaves",
            {"start_on": "2024-05-01", "end_on": "2024-05-02", "category": "Annual"},
        ),
    ],
)
def test_fractional_employee_id_never_selects_an_employee(
    owner, employee, route, payload
):
    previous = Event.objects.count()
    result = owner.post(
        BASE + route + "/", {**payload, "employee": employee["id"] + 0.5}, format="json"
    )
    assert result.status_code == 400 and "employee" in result.json()
    assert Event.objects.count() == previous


@pytest.mark.parametrize(
    ("route", "fields"),
    [
        (
            "expenses",
            dict(
                title="Office",
                date="2024-05-01",
                amount=["10", "20"],
                category="Travel",
                payment_method="Cash",
            ),
        ),
        (
            "letters",
            dict(
                subject="Meeting",
                date="2024-05-01",
                direction=["IN", "OUT"],
                party="Committee",
            ),
        ),
        (
            "staff",
            dict(
                username="example",
                password="Spring-Window-Z34",
                is_active=["false", "true"],
            ),
        ),
    ],
)
def test_repeated_form_fields_are_ambiguous(owner, route, fields):
    before = Event.objects.count()
    assert owner.post(BASE + route + "/", fields, format="multipart").status_code == 400
    assert Event.objects.count() == before


@pytest.mark.parametrize(
    "query",
    [
        "employees/?archived=yes",
        "employees/?department=A&department=B",
        "employee-leaves/?status=accepted",
        "employee-leaves/?archived=no",
        "employee-leaves/?employee=1&employee=2",
        "employee-leaves/?employee=1.0",
    ],
)
def test_invalid_list_filters(owner, query):
    assert owner.get(BASE + query).status_code == 400


def test_leave_details_ignore_stale_list_filters(owner, employee):
    root = BASE + "employee-leaves/"
    leave = owner.post(
        root,
        dict(
            employee=employee["id"],
            category="Annual",
            start_on="2024-06-01",
            end_on="2024-06-02",
        ),
    ).json()
    url = f"{root}{leave['id']}/"
    assert owner.get(url + "?status=rejected").status_code == 200
    assert owner.delete(url).status_code == 204
    assert owner.post(url + "restore/?search=irrelevant").status_code == 200
