from datetime import timedelta

from django.contrib.sessions.models import Session
from django.utils import timezone
from rest_framework.test import APIClient

URL = "/api/v1/auth/session/"


def test_generic_login_errors(browser, helper):
    csrf = browser.get(URL).json()["csrf"]
    browser.credentials(HTTP_X_CSRFTOKEN=csrf)
    attempts = [
        {"username": "nobody", "password": "incorrect"},
        {"username": helper.username, "password": "incorrect"},
        {"username": helper.username, "password": "Test-Only-31415!"},
    ]
    for index, data in enumerate(attempts):
        if index == 2:
            helper.is_active = False
            helper.save()
        result = browser.post(URL, data, format="json")
        assert result.status_code == 400
        assert result.json() == {"detail": "Invalid credentials."}
    assert browser.get(URL).json()["user"] is None


def test_expired_session(signed_in, settings):
    session = Session.objects.get(
        session_key=signed_in.cookies[settings.SESSION_COOKIE_NAME].value
    )
    assert (
        timedelta(minutes=59)
        < session.expire_date - timezone.now()
        <= timedelta(hours=1)
    )
    session.expire_date = timezone.now() - timedelta(seconds=1)
    session.save()
    assert signed_in.get("/api/v1/dashboard/").status_code == 403
    assert signed_in.get(URL).json()["user"] is None


def test_logout_revokes_saved_cookie(signed_in, settings):
    other = APIClient()
    other.cookies[settings.SESSION_COOKIE_NAME] = signed_in.cookies[
        settings.SESSION_COOKIE_NAME
    ].value
    assert signed_in.delete(URL).status_code == 204
    assert other.get(URL).json()["user"] is None


def test_login_rotation_and_cookie_flags(browser, helper, settings):
    old = browser.get(URL).json()["csrf"]
    response = browser.post(
        URL,
        {"username": "\uff41ssistant", "password": "Test-Only-31415!"},
        HTTP_X_CSRFTOKEN=old,
        format="json",
    )
    assert response.status_code == 200
    assert response.json()["user"] == {
        "id": helper.pk,
        "username": helper.username,
        "role": "staff",
    }
    cookie = response.cookies[settings.SESSION_COOKIE_NAME]
    assert cookie["httponly"] and cookie["samesite"] == "Strict"
    assert browser.delete(URL, HTTP_X_CSRFTOKEN=old).status_code == 403
    assert browser.delete(URL).status_code == 403
    assert (
        browser.delete(URL, HTTP_X_CSRFTOKEN=response.json()["csrf"]).status_code == 204
    )


def test_throttle_uses_direct_connection(browser, db):
    csrf = browser.get(URL).json()["csrf"]
    for attempt in range(11):
        response = browser.post(
            URL,
            {},
            format="json",
            HTTP_X_CSRFTOKEN=csrf,
            HTTP_X_FORWARDED_FOR=f"192.0.2.{attempt}",
        )
        assert response.status_code == (400 if attempt < 10 else 429)
    assert int(response["Retry-After"]) > 0
    assert browser.get(URL).status_code == 200


def test_cross_origin_session_denied(browser, db):
    token = browser.get(URL).json()["csrf"]
    response = browser.post(
        URL, {}, HTTP_X_CSRFTOKEN=token, HTTP_ORIGIN="https://example.org"
    )
    assert response.status_code == 403
    assert response.json() == {"detail": "CSRF verification failed."}
