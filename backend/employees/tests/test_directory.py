def test_directory(staff, employee):
    assert employee["joined_on"] == "2024-04-13"
    assert employee["joined_on_bs"] == "2081-01-01"
    assert employee["employee_code"].startswith("EMP-")
    url = f"/api/v1/employees/{employee['id']}/"
    assert "phone" not in staff.get(url).json()
    assert staff.patch(url, {"phone": "456"}).status_code == 403


def test_invalid_date(owner, employee):
    url = f"/api/v1/employees/{employee['id']}/"
    for date in ["BS:2081-13-01", "BS:invalid", "1500-01-01"]:
        assert owner.patch(url, {"joined_on": date}).status_code == 400
