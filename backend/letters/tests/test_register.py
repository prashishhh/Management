import pytest

from audit.models import Event
from letters.models import Letter, ReferenceSequence

URL = "/api/v1/letters/"
DATA = {
    "direction": "OUT",
    "date": "2024-04-13",
    "subject": "Request",
    "party": "Office",
    "status": "Draft",
}


@pytest.mark.parametrize(
    "change",
    [
        {"status": "Received"},
        {"status": "unknown"},
        {"sender_reference": "ABC"},
        {"reference": "ß" * 70},
        {"reference": "A\nB"},
        {"number": "123"},
    ],
)
def test_invalid_inputs(owner, change):
    assert owner.post(URL, dict(DATA, **change)).status_code == 400
    assert not Letter.objects.exists() and not ReferenceSequence.objects.exists()


def test_issue_and_archive(staff, owner):
    record = staff.post(URL, DATA).json()
    path = f"{URL}{record['id']}/"
    assert staff.patch(path, {"status": "Sent"}).status_code == 200
    assert staff.patch(path, {"status": "Draft"}).status_code == 400
    assert staff.patch(path, {"party": "Other"}).status_code == 400
    assert staff.patch(path, {"remarks": "confirmed"}).status_code == 200
    assert staff.delete(path).status_code == 403
    assert owner.delete(path).status_code == 204
    assert owner.post(path + "restore/").json()["reference"] == record["reference"]
    assert Event.objects.filter(action="update").count() == 2


def test_incoming_and_lookup(staff):
    response = staff.post(
        URL, dict(DATA, direction="IN", sender_reference="Ref-112", status="Received")
    )
    assert response.status_code == 201
    assert response.json()["sender_reference"] == "Ref-112"
    assert (
        staff.get(
            URL,
            {
                "search": "Ref-112",
                "direction": "IN",
                "status": "received",
                "from": "BS:2081-01-01",
            },
        ).json()["count"]
        == 1
    )
    assert staff.get(URL, {"from": "2024-02-01", "to": "2024-01-01"}).status_code == 400
    assert staff.get(URL, {"direction": "bad"}).status_code == 400
    assert staff.get(f"{URL}{response.json()['id']}/?direction=OUT").status_code == 200


def test_automatic_calendar_and_padding(settings, owner):
    settings.LETTER_YEAR = "BS"
    settings.LETTER_DIGITS = 6
    assert owner.post(URL, DATA).json()["reference"] == "OFF/OUT/2081/000001"
    assert (
        owner.post(URL, dict(DATA, date="2024-04-12")).json()["reference"]
        == "OFF/OUT/2080/000001"
    )


def test_unicode_duplicates(owner):
    assert owner.post(URL, dict(DATA, reference="\uff21BC")).status_code == 201
    assert owner.post(URL, dict(DATA, reference="abc")).status_code == 400


def test_failed_audit_does_not_consume_reference(owner, monkeypatch):
    def fail(**kwargs):
        raise RuntimeError

    with monkeypatch.context() as patch:
        patch.setattr(Event.objects, "create", fail)
        with pytest.raises(RuntimeError):
            owner.post(URL, DATA)
    assert owner.post(URL, DATA).json()["reference"].endswith("/0001")


@pytest.mark.parametrize("field", ["date", "direction", "reference"])
def test_protected_fields(owner, field):
    item = owner.post(URL, DATA).json()
    assert owner.patch(f"{URL}{item['id']}/", {field: item[field]}).status_code == 400


def test_status_defaults_and_final_states(owner):
    data = {k: v for k, v in DATA.items() if k != "status"}
    for direction, initial, end in [
        ("IN", "Received", "Closed"),
        ("OUT", "Draft", "Cancelled"),
    ]:
        record = owner.post(URL, dict(data, direction=direction)).json()
        assert record["status"] == initial
        url = f"{URL}{record['id']}/"
        assert owner.patch(url, {"status": end}).status_code == 200
        assert owner.patch(url, {"status": initial}).status_code == 400
