import pytest

from core.testing_files import image_bytes, pdf_bytes

URL = "/api/v1/employees/"
PROFILE = {
    "full_name": "Alex Example",
    "department": "Accounts",
    "designation": "Officer",
    "joined_on": "2024-05-01",
}


def test_form_create_defaults_to_active(owner):
    data = owner.post(URL, PROFILE).json()
    assert data["active"] is True
    assert owner.get("/api/v1/dashboard/").json()["employees"] == 1


def test_code_search(owner, employee):
    assert (
        owner.get(URL, {"search": employee["employee_code"].lower()}).json()["count"]
        == 1
    )


@pytest.mark.parametrize("params", [{"from": "2024-04-01"}, {"to": "2024-04-30"}])
def test_staff_cannot_infer_join_date(staff, employee, params):
    assert staff.get(URL, params).status_code == 403


@pytest.mark.parametrize(
    "params", [{"from": "2024-04-01", "to": "2024-03-01"}, {"active": "maybe"}]
)
def test_invalid_filter(owner, params):
    assert owner.get(URL, params).status_code == 400


@pytest.mark.parametrize(
    "changes",
    [
        {"phone": "not a number"},
        {"id": 123},
        {"active": True, "left_on": "2025-01-01"},
        {"employee_code": "EMP-12345"},
        {"active": False, "left_on": "2024-04-01"},
        {"archived_at": "2024-01-01"},
        {"joined_on_bs": "2080-01-01"},
        {"salary": 5000},
        {"name": "wrong field"},
        {},
    ],
)
def test_invalid_update_rejected(owner, employee, changes):
    url = f"{URL}{employee['id']}/"
    assert owner.patch(url, changes, format="json").status_code == 400
    assert owner.get(url).json() == employee


def test_directory_choices_search_and_filter(owner, staff):
    first = owner.post(URL, PROFILE, format="json").json()
    second = owner.post(
        URL,
        {
            **PROFILE,
            "department": " accounts  ",
            "designation": "OFFICER",
            "active": False,
            "full_name": "Other Person",
            "joined_on": "2024-05-02",
        },
        format="json",
    ).json()
    assert second["department"] == "Accounts"
    assert owner.get(URL + "choices/").json() == {
        "departments": ["Accounts"],
        "positions": ["Officer"],
    }
    assert staff.get(URL + "choices/").status_code == 403
    assert (
        staff.get(URL, {"active": "false", "search": "officer"}).json()["results"][0][
            "id"
        ]
        == second["id"]
    )
    assert (
        staff.get(URL, {"department": "accounts", "designation": "officer"}).json()[
            "count"
        ]
        == 2
    )
    assert owner.get(
        URL, {"from": first["joined_on"], "to": "BS:" + first["joined_on_bs"]}
    ).json()["results"] == [first]
    assert (
        owner.get(URL, {"search": first["employee_code"], "active": "false"}).json()[
            "count"
        ]
        == 0
    )


def test_private_fields_and_identity_reservation(owner, staff):
    from audit.models import Event

    payload = {
        **PROFILE,
        "address": "Current",
        "permanent_address": "Home",
        "identification_type": "Citizenship",
        "identification_number": "ab-151",
        "email": "owner@example.org",
        "phone": "+977 9800000000",
    }
    result = owner.post(URL, payload, format="json")
    assert result.status_code == 201, result.content
    record = result.json()
    assert record["identification_number"] == "AB-151"
    assert "AB-151" not in str(Event.objects.get().changes)
    detail = f"{URL}{record['id']}/"
    directory = staff.get(detail).json()
    assert set(directory) == {
        "id",
        "employee_code",
        "full_name",
        "department",
        "designation",
        "active",
    }
    assert staff.get(URL).json()["results"] == [directory]
    assert staff.get(URL, {"search": "ab-151"}).json()["count"] == 0
    assert owner.delete(detail).status_code == 204
    assert owner.get(detail).status_code == 404
    assert (
        owner.post(
            URL, {**payload, "identification_number": "AB-151"}, format="json"
        ).status_code
        == 400
    )
    assert owner.get(URL, {"archived": "true"}).json()["count"] == 1
    restored = owner.post(detail + "restore/").json()
    assert restored["employee_code"] == record["employee_code"]
    assert restored["address"] == "Current" and restored["permanent_address"] == "Home"
    assert (
        owner.patch(detail, {"identification_type": ""}, format="json").status_code
        == 400
    )
    assert (
        owner.patch(
            detail,
            {"identification_number": "", "identification_type": ""},
            format="json",
        ).status_code
        == 200
    )


@pytest.mark.parametrize("format", ["json", "multipart"])
def test_departure_and_return(owner, employee, format):
    url = f"{URL}{employee['id']}/"
    response = owner.patch(
        url, {"active": False, "left_on": "BS:2081-01-01"}, format=format
    )
    assert response.json()["left_on"] == "2024-04-13"
    assert owner.get("/api/v1/dashboard/").json()["employees"] == 0
    assert (
        owner.put(url, {**PROFILE, "joined_on": "2024-04-13"}, format=format).json()[
            "active"
        ]
        is False
    )
    assert owner.patch(url, {"active": True}, format=format).status_code == 400
    result = owner.patch(url, {"active": True, "left_on": None}, format="json")
    assert result.json()["left_on_bs"] is None and result.json()["active"] is True


def test_employee_photo_link(owner, staff, employee):
    from django.core.files.uploadedfile import SimpleUploadedFile

    url = f"{URL}{employee['id']}/"
    other = owner.post(URL, PROFILE).json()

    def upload(filename, content):
        response = owner.post(
            "/api/v1/documents/",
            {
                "title": "Private",
                "category": "Employee",
                "employee": employee["id"],
                "file": SimpleUploadedFile(filename, content),
            },
        )
        assert response.status_code == 201
        return response.json()["id"]

    pdf = upload("contract.pdf", pdf_bytes())
    image = upload("photo.jpg", image_bytes("JPEG"))
    assert owner.patch(url, {"photo": pdf}).status_code == 400
    assert owner.patch(f"{URL}{other['id']}/", {"photo": image}).status_code == 400
    assert owner.patch(url, {"photo": image}).json()["photo"] == image
    assert "photo" not in staff.get(url).json()
    assert staff.get(f"/api/v1/documents/{image}/download/").status_code == 404
    assert owner.delete(f"/api/v1/documents/{image}/").status_code == 204
    assert owner.get(url).json()["photo"] is None
    assert owner.patch(url, {"photo": image}).status_code == 400


def test_audit_failure_rolls_back_profile_and_catalog(owner, monkeypatch):
    from audit.models import Event
    from employees.models import Department, Employee, Position

    def fail(**kwargs):
        raise RuntimeError("audit unavailable")

    monkeypatch.setattr(Event.objects, "create", fail)
    with pytest.raises(RuntimeError, match="audit unavailable"):
        owner.post(URL, PROFILE)
    assert not any(model.objects.exists() for model in (Employee, Department, Position))


def test_employee_archive_keeps_related_files_and_salary_history(owner, employee):
    from django.core.files.uploadedfile import SimpleUploadedFile

    staff_id = employee["id"]
    profile = f"{URL}{staff_id}/"
    payroll = owner.post(
        "/api/v1/payroll/",
        {
            "employee": staff_id,
            "amount": "12345.67",
            "kind": "rate",
            "date": "2025-02-01",
        },
    )
    contract = owner.post(
        "/api/v1/documents/",
        {
            "employee": staff_id,
            "title": "Contract",
            "category": "Agreement",
            "file": SimpleUploadedFile("agreement.pdf", pdf_bytes()),
        },
    )
    assert payroll.status_code == contract.status_code == 201
    assert owner.delete(profile).status_code == 204
    assert owner.get("/api/v1/dashboard/").json()["employees"] == 0
    assert owner.post(profile + "restore/").status_code == 200
    assert owner.get("/api/v1/payroll/", {"employee": staff_id}).json()["results"] == [
        payroll.json()
    ]
    assert owner.get("/api/v1/documents/", {"employee": staff_id}).json()[
        "results"
    ] == [contract.json()]


def test_employee_profile_session_and_csrf(owner, staff):
    from rest_framework.test import APIClient

    client = APIClient(enforce_csrf_checks=True)

    def sign_in(username):
        path = "/api/v1/auth/session/"
        token = client.get(path).json()["csrf"]
        result = client.post(
            path,
            {"username": username, "password": "test-password"},
            HTTP_X_CSRFTOKEN=token,
        )
        return result.json()["csrf"]

    csrf = sign_in("boss")
    assert client.post(URL, PROFILE).status_code == 403
    created = client.post(
        URL, dict(PROFILE, full_name="अञ्जली शर्मा"), HTTP_X_CSRFTOKEN=csrf
    )
    assert created.status_code == 201
    token = sign_in("helper")
    assert client.post(URL, PROFILE, HTTP_X_CSRFTOKEN=token).status_code == 403
    results = client.get(URL, {"search": "अञ्जली"}).json()["results"]
    assert results[0]["full_name"] == "अञ्जली शर्मा" and "email" not in results[0]
