from rest_framework.test import APIClient

from accounts.models import User


def test_session_csrf(owner):
    api = APIClient(enforce_csrf_checks=True)
    endpoint = "/api/v1/auth/session/"
    creds = {"username": "boss", "password": "test-password"}
    assert api.get("/api/v1/expenses/").status_code == 403
    assert api.post(endpoint, creds).status_code == 403
    csrf = api.get(endpoint).json()["csrf"]
    session = api.post(endpoint, creds, HTTP_X_CSRFTOKEN=csrf).json()
    assert session["user"]["role"] == "owner"
    assert api.get("/api/v1/expenses/").status_code == 200
    assert api.delete(endpoint, HTTP_X_CSRFTOKEN=session["csrf"]).status_code == 204
    assert api.get("/api/v1/expenses/").status_code == 403


def test_staff_management(owner, staff):
    url = "/api/v1/staff/"
    assert staff.get(url).status_code == 403
    response = owner.post(url, {"username": "new", "password": "Sample-23984!"})
    assert response.status_code == 201
    assert "password" not in response.json()
    user = User.objects.get(username="new")
    assert user.check_password("Sample-23984!") and not user.is_superuser
