def test_numbering(owner):
    url = "/api/v1/letters/"
    data = {
        "direction": "OUT",
        "date": "2026-03-05",
        "subject": "Test",
        "party": "Supplier",
        "status": "Sent",
    }
    first = owner.post(url, data).json()
    detail = f"{url}{first['id']}/"
    assert owner.patch(detail, {"reference": "other"}).status_code == 400
    assert owner.delete(detail).status_code == 204
    assert (
        owner.post(url, dict(data, reference=first["reference"].lower())).status_code
        == 400
    )
    assert owner.post(url, data).json()["reference"].endswith("/0002")
    assert (
        owner.post(url, dict(data, direction="IN", status="Received"))
        .json()["reference"]
        .endswith("/0001")
    )


def test_manual_reference_skips_reserved_number(owner, settings):
    settings.LETTER_PREFIX = "ABC"
    url = "/api/v1/letters/"
    data = {
        "direction": "IN",
        "date": "2026-01-01",
        "subject": "Inquiry",
        "party": "Company",
        "status": "Received",
    }
    assert owner.post(url, dict(data, reference="abc/in/2026/0001")).status_code == 201
    assert owner.post(url, data).json()["reference"] == "ABC/IN/2026/0002"
