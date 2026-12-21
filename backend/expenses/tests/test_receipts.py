import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from audit.models import Event
from core.testing_files import image_bytes, pdf_bytes
from documents.models import Document
from expenses.views.entries import ExpenseViewSet


def upload(name="sample.pdf", content=pdf_bytes()):
    return SimpleUploadedFile(name, content)


def test_multiple_receipts_and_archival(expense, staff, owner):
    url = f"/api/v1/expenses/{expense['id']}/"
    reply = staff.post(
        url + "receipts/",
        {"files": [upload(), upload("photo.jpg", image_bytes("JPEG"))]},
    )
    assert reply.status_code == 201, reply.content
    items = reply.json()
    assert len(items) == 2 and all(row["expense"] == expense["id"] for row in items)
    assert Event.objects.filter(resource="documents.document").count() == 2
    assert staff.get(url).json()["receipt_count"] == 2
    query = {"has_receipt": "true"}
    assert staff.get("/api/v1/expenses/", query).json()["count"] == 1
    totals = staff.get("/api/v1/expenses/summary/", query).json()
    assert totals["total_npr"] == expense["amount"] and totals["count"] == 1
    doc = f"/api/v1/documents/{items[0]['id']}/"
    assert b"".join(staff.get(doc + "download/").streaming_content) == pdf_bytes()
    assert owner.delete(doc).status_code == 204
    assert staff.get(url).json()["receipt_count"] == 1
    assert owner.delete(url).status_code == 204
    assert staff.post(url + "receipts/", {"files": [upload()]}).status_code == 404
    assert (
        staff.get("/api/v1/documents/", {"expense": expense["id"]}).json()["count"] == 0
    )
    assert owner.post(url + "restore/").json()["receipt_count"] == 1
    assert owner.post(doc + "restore/").status_code == 200
    assert staff.get(url).json()["receipt_count"] == 2


@pytest.mark.parametrize(
    "bad",
    [
        [],
        [("a.jpg", b"%PDF-1.7")],
        [("a.txt", b"invalid")],
        [("a.png", b"")],
        [("a.pdf", b"%PDF-x")] * 11,
    ],
)
def test_bad_receipts_rejected_before_saving(staff, expense, bad):
    files = [upload(name, content) for name, content in bad]
    if files:
        files.insert(0, upload())
    assert (
        staff.post(
            f"/api/v1/expenses/{expense['id']}/receipts/", {"files": files}
        ).status_code
        == 400
    )
    assert not Document.objects.exists()


def test_rollback_cleans_disk_and_audit(
    staff, expense, monkeypatch, settings, tmp_path
):
    settings.MEDIA_ROOT = tmp_path
    log = ExpenseViewSet.log

    def fail(self, record, *args, **kwargs):
        if record.filename == "second.pdf":
            raise RuntimeError("audit unavailable")
        log(self, record, *args, **kwargs)

    monkeypatch.setattr(ExpenseViewSet, "log", fail)
    with pytest.raises(RuntimeError, match="audit unavailable"):
        staff.post(
            f"/api/v1/expenses/{expense['id']}/receipts/",
            {"files": [upload(), upload("second.pdf")]},
        )
    assert not Document.objects.exists()
    assert not Event.objects.filter(resource="documents.document").exists()
    assert not [path for path in tmp_path.rglob("*") if path.is_file()]


def test_receipts_decoded_once_per_file(
    staff, expense, monkeypatch, tmp_path, settings
):
    from documents import serializers

    settings.MEDIA_ROOT = tmp_path
    calls = []
    original = serializers.decode

    def check(name, data):
        calls.append(name)
        return original(name, data)

    monkeypatch.setattr(serializers, "decode", check)
    response = staff.post(
        f"/api/v1/expenses/{expense['id']}/receipts/",
        {"files": [upload("one.pdf"), upload("two.pdf")]},
    )
    assert response.status_code == 201
    assert calls == ["one.pdf", "two.pdf"]
