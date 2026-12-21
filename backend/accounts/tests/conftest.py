import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from accounts.models import User


@pytest.fixture(autouse=True)
def isolate_throttles():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def helper(db):
    return User.objects.create_user("assistant", password="Test-Only-31415!")


@pytest.fixture
def browser():
    return APIClient(enforce_csrf_checks=True)


@pytest.fixture
def signed_in(browser, helper):
    url = "/api/v1/auth/session/"
    token = browser.get(url).json()["csrf"]
    response = browser.post(
        url,
        {"username": helper.username, "password": "Test-Only-31415!"},
        format="json",
        HTTP_X_CSRFTOKEN=token,
    )
    assert response.status_code == 200
    browser.credentials(HTTP_X_CSRFTOKEN=response.json()["csrf"])
    return browser
