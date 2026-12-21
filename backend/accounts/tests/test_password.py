import pytest
from rest_framework.test import APIClient

from audit.models import Event

PASSWORD = "/api/v1/auth/password/"
SESSION = "/api/v1/auth/session/"
OLD = "Test-Only-31415!"
NEW = "Changed-42903! "


@pytest.mark.parametrize(
    ("current", "new", "error"),
    [
        ("wrong", NEW, "current_password"),
        (OLD, OLD, "new_password"),
        (OLD, "weak", "new_password"),
        (OLD, "123456789012345", "new_password"),
        (OLD, "password", "new_password"),
        (OLD, "assistant", "new_password"),
        (OLD, 1234, "new_password"),
    ],
)
def test_reject_invalid_changes(signed_in, helper, current, new, error):
    response = signed_in.post(
        PASSWORD, {"current_password": current, "new_password": new}, format="json"
    )
    assert response.status_code == 400
    assert error in response.json()
    helper.refresh_from_db()
    assert helper.check_password(OLD)
    assert list(Event.objects.values_list("action", flat=True)) == ["login"]


def test_change_keeps_only_current_session(signed_in, helper, settings):
    second = APIClient()
    second.force_login(helper)
    previous_key = signed_in.cookies[settings.SESSION_COOKIE_NAME].value
    data = {"current_password": OLD, "new_password": NEW}
    assert signed_in.post(PASSWORD, data, format="json").status_code == 204
    assert signed_in.cookies[settings.SESSION_COOKIE_NAME].value != previous_key
    assert signed_in.get(SESSION).json()["user"]["id"] == helper.pk
    assert second.get(SESSION).json()["user"] is None
    helper.refresh_from_db()
    assert helper.check_password(NEW) and not helper.check_password(NEW.strip())
    assert not helper.check_password(OLD)
    event = Event.objects.get(action="password_change")
    assert event.actor == helper and event.action == "password_change"
    assert event.changes == {}


def test_change_needs_csrf(signed_in):
    signed_in.credentials()
    assert (
        signed_in.post(
            PASSWORD, {"current_password": OLD, "new_password": NEW}
        ).status_code
        == 403
    )


def test_change_attempts_limited(signed_in):
    for _ in range(5):
        assert (
            signed_in.post(
                PASSWORD, {"current_password": "wrong", "new_password": NEW}
            ).status_code
            == 400
        )
    assert signed_in.post(PASSWORD, {}).status_code == 429
