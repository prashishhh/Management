from datetime import date

import pytest


@pytest.fixture
def today(monkeypatch):
    day = date(2024, 4, 14)
    monkeypatch.setattr("django.utils.timezone.localdate", lambda: day)
    return day


@pytest.fixture
def add_expense(staff):
    def add(amount, day="2024-04-13", category="Travel"):
        result = staff.post(
            "/api/v1/expenses/",
            {
                "title": "Taxi",
                "category": category,
                "amount": amount,
                "date": day,
                "payment_method": "Cash",
            },
        )
        assert result.status_code == 201, result.content
        return result.json()

    return add
