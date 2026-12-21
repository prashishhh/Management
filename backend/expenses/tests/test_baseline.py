from django.utils.timezone import localdate


def test_expenses(owner, staff):
    url = "/api/v1/expenses/"
    data = {
        "title": "Rent",
        "category": "Office",
        "date": localdate().isoformat(),
        "amount": "0",
        "payment_method": "cash",
    }
    assert staff.post(url, data).status_code == 400
    expense = staff.post(url, dict(data, amount="500.10")).json()
    detail = f"{url}{expense['id']}/"
    assert owner.patch(detail, {"amount": "600.01"}).status_code == 200
    assert staff.get("/api/v1/audit/").status_code == 403
    changes = owner.get("/api/v1/audit/").json()["results"][0]["changes"]
    assert changes["before"]["amount"] == "500.10"
    assert owner.get("/api/v1/dashboard/").json()["month_npr"] == "600.01"
    assert staff.delete(detail).status_code == 403
    assert owner.delete(detail).status_code == 204
    assert owner.get("/api/v1/dashboard/").json()["year_npr"] == "0.00"
    assert owner.get(url + "?archived=true").json()["count"] == 1
    assert owner.post(detail + "restore/").status_code == 200
    assert owner.get(url).json()["count"] == 1


def test_filters(staff):
    url = "/api/v1/expenses/"
    response = staff.post(
        url,
        {
            "title": "Taxi",
            "category": "Travel",
            "date": "2024-04-13",
            "amount": "12.50",
            "payment_method": "cash",
        },
    )
    assert response.status_code == 201
    assert (
        staff.get(url, {"from": "BS:2081-01-01", "category": "Travel"}).json()["count"]
        == 1
    )
    assert staff.get(url, {"to": "2024-04-12"}).json()["count"] == 0
    assert staff.get(url, {"from": "invalid"}).status_code == 400
