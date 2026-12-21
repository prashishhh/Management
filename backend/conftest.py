import pytest
from rest_framework.test import APIClient

from accounts.models import User


@pytest.fixture
def owner(db):
    client = APIClient()
    client.force_authenticate(
        User.objects.create_superuser("boss", password="test-password")
    )
    return client


@pytest.fixture
def staff(db):
    client = APIClient()
    client.force_authenticate(
        User.objects.create_user("helper", password="test-password")
    )
    return client


@pytest.fixture
def employee(owner):
    response = owner.post(
        "/api/v1/employees/",
        {
            "full_name": "Sample",
            "department": "Office",
            "designation": "Manager",
            "joined_on": "BS:2081-01-01",
            "phone": "123",
        },
    )
    assert response.status_code == 201, response.content
    return response.json()
