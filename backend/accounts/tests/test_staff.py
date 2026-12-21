import pytest

from accounts.models import User

STAFF = "/api/v1/staff/"
SESSION = "/api/v1/auth/session/"


def test_disable_then_reenable_does_not_revive_session(owner, signed_in, helper):
    url = f"{STAFF}{helper.pk}/"
    for active in (False, True):
        assert owner.patch(url, {"is_active": active}, format="json").status_code == 200
    assert signed_in.get(SESSION).json()["user"] is None


def test_rename_validates_password_against_final_username(owner, helper):
    response = owner.patch(
        f"{STAFF}{helper.pk}/",
        {"username": "NewEmployeeName", "password": "NewEmployeeName"},
    )
    assert response.status_code == 400
    assert "password" in response.json()


def test_normalized_duplicate_username(owner, helper):
    duplicate = "\uff41ssistant"
    response = owner.post(STAFF, {"username": duplicate, "password": "Example#23579"})
    assert response.status_code == 400
    assert "username" in response.json()


def test_omitted_active_flag_on_form_create(owner):
    response = owner.post(STAFF, {"username": "person", "password": "Example#23579"})
    assert response.status_code == 201
    assert User.objects.get(username="person").is_active


@pytest.mark.parametrize(
    "field", ["role", "is_staff", "is_superuser", "groups", "user_permissions"]
)
def test_reject_privilege_changes(owner, helper, field):
    url = f"{STAFF}{helper.pk}/"
    assert owner.patch(url, {field: True}, format="json").status_code == 400
    helper.refresh_from_db()
    assert not helper.is_superuser and not helper.is_staff


def test_staff_cannot_manage_accounts(signed_in, helper):
    assert (
        signed_in.post(
            STAFF, {"username": "other", "password": "Other-456!"}
        ).status_code
        == 403
    )
    assert (
        signed_in.patch(
            f"{STAFF}{helper.pk}/", {"is_active": False}, format="json"
        ).status_code
        == 403
    )


def test_owners_excluded_from_staff_management(owner, helper):
    boss = User.objects.get(username="boss")
    assert (
        owner.patch(
            f"{STAFF}{boss.pk}/", {"is_active": False}, format="json"
        ).status_code
        == 404
    )
    assert owner.get(STAFF).json()["results"] == [
        {"id": helper.pk, "username": "assistant", "is_active": True}
    ]


def test_owner_reset_only_revokes_target(owner, helper, signed_in):
    from rest_framework.test import APIClient

    from audit.models import Event

    other = APIClient()
    other.force_login(User.objects.get(username="boss"))
    password = "New-Password-9534!"
    response = owner.patch(
        f"{STAFF}{helper.pk}/", {"password": password}, format="json"
    )
    assert response.status_code == 200
    assert signed_in.get(SESSION).json()["user"] is None
    assert other.get(SESSION).json()["user"]["role"] == "owner"
    helper.refresh_from_db()
    assert helper.check_password(password)
    event = Event.objects.get(action="staff_update")
    assert event.changes["password_reset"] is True
    for value in (password, helper.password):
        assert value not in str(event.changes) and value not in str(response.json())


@pytest.mark.parametrize(
    "data",
    [
        {"username": "sample", "password": "short"},
        {"username": "sample"},
        {"username": "invalid space", "password": "Sample-8432!"},
        {"username": "sample", "password": "Sample-8432!", "role": "owner"},
    ],
)
def test_bad_staff_creation(owner, data):
    assert owner.post(STAFF, data, format="json").status_code == 400
    assert not User.objects.filter(is_superuser=False).exists()
