import pytest
from django.utils.timezone import localdate

from audit.models import Event
from expenses.models import Expense

URL = "/api/v1/audit/"


@pytest.fixture
def expense(staff):
    return staff.post(
        "/api/v1/expenses/",
        {
            "title": "Fare",
            "category": "Travel",
            "amount": "200",
            "date": "2024-04-14",
            "payment_method": "Cash",
        },
    ).json()


def test_archive_restore_snapshots(owner, expense):
    path = f"/api/v1/expenses/{expense['id']}/"
    assert (
        owner.delete(path, HTTP_X_CHANGE_REASON="Duplicate receipt").status_code == 204
    )
    assert owner.post(path + "restore/").status_code == 200
    restored, archived, created = owner.get(URL).json()["results"]
    assert archived["reason"] == "Duplicate receipt"
    assert archived["changes"]["before"] == expense
    assert archived["changes"]["after"]["archived_at"]
    assert restored["changes"]["before"] == archived["changes"]["after"]
    assert restored["changes"]["after"]["archived_at"] is None
    assert created["actor_name"] == "helper" and restored["actor_name"] == "boss"


def test_rollback_on_archive_audit_failure(owner, expense, monkeypatch):
    def fail(**kwargs):
        raise RuntimeError("audit unavailable")

    monkeypatch.setattr(Event.objects, "create", fail)
    with pytest.raises(RuntimeError):
        owner.delete(f"/api/v1/expenses/{expense['id']}/")
    assert Expense.objects.get().archived_at is None


def test_snapshot_identity_and_filters(owner, expense, employee):
    event = Event.objects.get(resource="expenses.expense")
    actor = event.actor
    actor.username = "renamed"
    actor.save()
    data = owner.get(
        URL,
        {
            "resource": "expenses.expense",
            "actor": actor.pk,
            "record_id": expense["id"],
            "action": "create",
            "from": localdate().isoformat(),
            "to": localdate().isoformat(),
        },
    ).json()
    assert data["count"] == 1 and data["results"][0]["actor_name"] == "helper"
    assert owner.get(URL, {"search": "helper"}).json()["count"] == 1
    assert (
        owner.get(URL, {"actor": actor.pk, "resource": "employees.employee"}).json()[
            "count"
        ]
        == 0
    )


@pytest.mark.parametrize(
    "params",
    [
        "actor=bad",
        "record_id=-1",
        "from=bad",
        "from=2025-01-01&to=2024-05-01",
        "actor=1&actor=2",
        "unknown=1",
    ],
)
def test_bad_filters(owner, params):
    assert owner.get(URL + "?" + params).status_code == 400


def test_no_destructive_events(owner, staff, expense):
    event = Event.objects.get(resource="expenses.expense")
    path = f"{URL}{event.pk}/"
    assert staff.get(path).status_code == 403
    assert owner.delete(path).status_code == 405
    assert owner.patch(path, {"action": "edit"}).status_code == 405
    assert owner.post(URL, {}).status_code == 405
    with pytest.raises(ValueError):
        event.save()
    with pytest.raises(ValueError):
        event.delete()
    with pytest.raises(ValueError):
        Event.objects.update(action="rewrite")
    with pytest.raises(ValueError):
        Event.objects.all().delete()


def test_session_history(owner):
    from rest_framework.test import APIClient

    browser = APIClient(enforce_csrf_checks=True)
    path = "/api/v1/auth/session/"
    token = browser.get(path).json()["csrf"]
    reply = browser.post(
        path, {"username": "boss", "password": "test-password"}, HTTP_X_CSRFTOKEN=token
    )
    assert reply.status_code == 200
    assert (
        browser.delete(path, HTTP_X_CSRFTOKEN=reply.json()["csrf"]).status_code == 204
    )
    events = owner.get(URL).json()["results"]
    assert [e["action"] for e in events] == ["logout", "login"]
    assert "test-password" not in str(events) and token not in str(events)


def test_report_exports_recorded(owner, expense):
    assert owner.get("/api/v1/reports/export/?type=xlsx").status_code == 200
    assert owner.get("/api/v1/expenses/export/?type=xlsx").status_code == 200
    actions = owner.get(URL, {"action": "export"}).json()["results"]
    assert {item["resource"] for item in actions} == {
        "reports.summary",
        "reports.expenses",
    }
    assert all(item["record_id"] is None for item in actions)


def test_invalid_reason_rolls_back(owner, expense):
    path = f"/api/v1/expenses/{expense['id']}/"
    assert (
        owner.patch(
            path, {"amount": "310.20"}, HTTP_X_CHANGE_REASON="a" * 301
        ).status_code
        == 400
    )
    assert owner.get(path).json() == expense
    assert Event.objects.count() == 1


def test_changed_fields(owner, expense):
    path = f"/api/v1/expenses/{expense['id']}/"
    owner.patch(path, {"amount": "314.23", "description": "Correction"})
    item = owner.get(URL, {"action": "update"}).json()["results"][0]
    assert item["changed_fields"] == ["amount", "description"]
