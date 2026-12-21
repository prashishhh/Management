def test_history(owner, staff, employee):
    url = "/api/v1/payroll/"
    assert staff.get(url).status_code == 403
    for kind in ["rate", "advance", "payment", "deduction"]:
        result = owner.post(
            url,
            {
                "kind": kind,
                "employee": employee["id"],
                "amount": "123.45",
                "date": "2025-01-01",
            },
        )
        assert result.status_code == 201, result.content
        assert (
            owner.patch(f"{url}{result.json()['id']}/", {"amount": "45"}).status_code
            == 405
        )
    assert owner.get(url).json()["count"] == 4
