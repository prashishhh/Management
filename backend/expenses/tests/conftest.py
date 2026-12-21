import pytest


@pytest.fixture
def payload():
    return {
        "title": "Taxi",
        "category": "Travel",
        "amount": "15.20",
        "date": "2024-04-13",
        "vendor": "Example",
        "payment_method": "Cash",
        "description": "Station transfer",
    }


@pytest.fixture
def expense(staff, payload):
    response = staff.post("/api/v1/expenses/", payload, format="json")
    assert response.status_code == 201, response.content
    return response.json()
