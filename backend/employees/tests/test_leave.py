import pytest

URL = "/api/v1/employee-leaves/"


@pytest.fixture
def leave_data(employee):
    return {
        "employee": employee["id"],
        "category": "Annual",
        "start_on": "BS:2081-01-02",
        "end_on": "2024-04-16",
        "reason": "Private note",
    }


@pytest.fixture
def leave(owner, leave_data):
    reply = owner.post(URL, leave_data, format="json")
    assert reply.status_code == 201, reply.content
    return reply.json()


def test_leave_dates_and_approval(owner, leave):
    from audit.models import Event

    assert leave["start_on"] == "2024-04-14" and leave["end_on_bs"] == "2081-01-04"
    assert leave["days"] == 3 and leave["status"] == "pending"
    detail = f"{URL}{leave['id']}/"
    assert owner.patch(detail, {"status": "approved"}).status_code == 200
    assert owner.get(URL, {"status": "pending"}).json()["count"] == 0
    assert (
        owner.get(URL, {"employee": leave["employee"], "status": "approved"}).json()[
            "count"
        ]
        == 1
    )
    event = Event.objects.filter(resource="employees.leave", action="update").get()
    assert event.changes["before"]["status"] == "pending"
    assert event.changes["after"]["status"] == "approved"


def test_owner_only(staff, leave, leave_data):
    detail = f"{URL}{leave['id']}/"
    assert staff.get(URL).status_code == 403
    assert staff.get(detail).status_code == 403
    assert staff.post(URL, leave_data).status_code == 403
    assert staff.patch(detail, {"status": "approved"}).status_code == 403
    assert staff.delete(detail).status_code == 403
    assert staff.post(detail + "restore/").status_code == 403


@pytest.mark.parametrize(
    "change",
    [
        {"end_on": "2024-04-13"},
        {"start_on": "2024-04-12"},
        {"status": "unknown"},
        {"start_on": "BS:2081-13-01"},
        {"days": 20},
        {"employee": 9999},
        {"category": " "},
    ],
)
def test_invalid_leave(owner, leave_data, change):
    assert owner.post(URL, {**leave_data, **change}, format="json").status_code == 400
    assert owner.get(URL).json()["count"] == 0


@pytest.mark.parametrize(
    ("start", "end"),
    [
        ("2024-04-13", "2024-04-14"),
        ("2024-04-16", "2024-04-20"),
        ("2024-04-13", "2024-04-20"),
        ("2024-04-15", "2024-04-15"),
    ],
)
def test_overlap_boundaries(owner, leave, leave_data, start, end):
    payload = {**leave_data, "start_on": start, "end_on": end}
    assert owner.post(URL, payload).status_code == 400
    rejected = owner.post(URL, dict(payload, status="rejected")).json()
    assert (
        owner.patch(f"{URL}{rejected['id']}/", {"status": "approved"}).status_code
        == 400
    )


def test_leave_cannot_move_to_another_employee(owner, leave, leave_data):
    other = owner.post(
        "/api/v1/employees/",
        {
            "full_name": "Other",
            "department": "HR",
            "designation": "Manager",
            "joined_on": "2024-01-01",
        },
    ).json()
    assert owner.post(URL, dict(leave_data, employee=other["id"])).status_code == 201
    assert (
        owner.patch(
            f"{URL}{leave['id']}/", {"employee": other["id"], "status": "rejected"}
        ).status_code
        == 400
    )


def test_adjacent_leave_and_restore_conflict(owner, leave, leave_data):
    detail = f"{URL}{leave['id']}/"
    other = owner.post(
        URL, dict(leave_data, start_on="2024-04-17", end_on="2024-04-17")
    ).json()
    assert other["days"] == 1
    assert owner.patch(detail, {"end_on": "2024-04-17"}).status_code == 400
    assert owner.delete(detail).status_code == 204
    replacement = owner.post(URL, leave_data).json()
    assert owner.post(detail + "restore/").status_code == 400
    assert owner.delete(f"{URL}{replacement['id']}/").status_code == 204
    assert owner.post(detail + "restore/").status_code == 200


def test_employment_period_and_archiving(owner, leave, leave_data):
    profile = f"/api/v1/employees/{leave['employee']}/"
    detail = f"{URL}{leave['id']}/"
    assert owner.patch(profile, {"joined_on": "2024-04-15"}).status_code == 400
    assert (
        owner.patch(profile, {"active": False, "left_on": "2024-04-15"}).status_code
        == 400
    )
    assert (
        owner.patch(profile, {"active": False, "left_on": "2024-04-16"}).status_code
        == 200
    )
    assert (
        owner.post(
            URL, dict(leave_data, start_on="2024-04-17", end_on="2024-04-17")
        ).status_code
        == 400
    )
    assert owner.delete(profile).status_code == 204
    assert owner.get(detail).status_code == 200
    assert owner.patch(detail, {"status": "approved"}).status_code == 400
    assert owner.post(URL, dict(leave_data, status="rejected")).status_code == 400
    assert owner.post(profile + "restore/").status_code == 200
    assert owner.patch(detail, {"status": "approved"}).status_code == 200


def test_archived_parent_freezes_leave(owner, leave):
    assert owner.delete(f"/api/v1/employees/{leave['employee']}/").status_code == 204
    assert owner.delete(f"{URL}{leave['id']}/").status_code == 400
