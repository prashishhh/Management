from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from audit.models import Event
from core.testing_files import image_bytes, pdf_bytes
from documents.models import Document

URL = "/api/v1/documents/"


def post(client, filename="a.pdf", content=None, **values):
    return client.post(
        URL,
        {
            "title": "Report",
            "category": "Legal",
            "file": SimpleUploadedFile(
                filename, content if content is not None else pdf_bytes()
            ),
            **values,
        },
    )


@pytest.mark.parametrize(
    ("name", "content"),
    [
        ("a.pdf", b"%PDF-broken"),
        ("a.png", b"\x89PNG\r\n\x1a\n"),
        ("a.jpg", b"\xff\xd8\xffcorrupt"),
        ("a.png", image_bytes("JPEG")),
        ("test.exe", pdf_bytes()),
    ],
)
def test_invalid_file(owner, name, content):
    assert post(owner, name, content).status_code == 400
    assert not Document.objects.exists()


def test_failed_audit_cleans_file(owner, settings, tmp_path, monkeypatch):
    settings.MEDIA_ROOT = tmp_path

    def fail(**kw):
        raise RuntimeError

    monkeypatch.setattr(Event.objects, "create", fail)
    with pytest.raises(RuntimeError):
        post(owner)
    assert not Document.objects.exists()
    assert not [f for f in tmp_path.rglob("*") if f.is_file()]


def test_metadata_visibility(owner, staff):
    result = post(owner, description="Tax receipt")
    assert result.status_code == 201
    detail = f"{URL}{result.json()['id']}/"
    assert staff.get(detail).status_code == 404
    assert staff.get(detail + "preview/").status_code == 404
    assert staff.post(detail + "restore/").status_code == 403
    assert (
        owner.patch(detail, {"description": "Quarterly"}, format="json").status_code
        == 200
    )
    assert owner.get(URL, {"search": "Quarterly"}).json()["count"] == 1
    assert owner.patch(detail, {"expense": 3}, format="json").status_code == 400
    assert owner.patch(detail, {"filename": "other"}, format="json").status_code == 400


def test_private_link_early_rejection(staff, employee):
    assert post(staff, employee=employee["id"]).status_code == 403
    assert post(staff, employee=999).status_code == 403
    assert post(staff).status_code == 403


@pytest.mark.parametrize(
    ("name", "data", "pages"),
    [
        ("scan.jpg", image_bytes("JPEG"), 1),
        ("file.png", image_bytes(), 1),
        ("letter.pdf", pdf_bytes(2), 2),
    ],
)
def test_previews(owner, name, data, pages):
    reply = post(owner, name, data).json()
    path = f"{URL}{reply['id']}/preview/"
    response = owner.get(path, {"page": pages})
    assert response.status_code == 200
    assert response["Content-Type"] == "image/png"
    assert Image.open(BytesIO(response.content)).format == "PNG"
    assert owner.get(path, {"page": pages + 1}).status_code == 400
    assert owner.get(path, {"page": "bad"}).status_code == 400
    with open(Document.objects.get().file.path, "wb") as stream:
        stream.write(b"changed")
    assert owner.get(path).status_code == 409


def test_letter_link_lifecycle(owner, staff, employee):
    item = staff.post(
        "/api/v1/letters/",
        {
            "direction": "IN",
            "party": "Client",
            "date": "2025-03-02",
            "subject": "Enquiry",
        },
    ).json()
    parent = f"/api/v1/letters/{item['id']}/"
    assert post(owner, letter=item["id"], employee=employee["id"]).status_code == 400
    response = post(staff, letter=item["id"])
    assert response.status_code == 201
    detail = f"{URL}{response.json()['id']}/"
    assert staff.patch(detail, {"title": "Update"}).status_code == 403
    assert staff.get(parent).json()["attachment_count"] == 1
    assert staff.get(detail + "preview/").status_code == 200
    assert owner.delete(parent).status_code == 204
    for action in ("", "preview/", "download/"):
        assert staff.get(detail + action).status_code == 404
    assert post(staff, letter=item["id"]).status_code == 400
    assert owner.post(parent + "restore/").status_code == 200
    assert staff.get(detail).status_code == 200
    assert owner.delete(detail).status_code == 204
    assert staff.get(parent).json()["attachment_count"] == 0
    assert owner.post(detail + "restore/").status_code == 200
    assert staff.get(parent).json()["attachment_count"] == 1


def test_bulk_fields_fail_closed(owner):
    files = [SimpleUploadedFile("test.pdf", pdf_bytes()) for _ in range(2)]
    assert (
        owner.post(URL, {"file": files, "title": "Test", "category": "A"}).status_code
        == 400
    )
    assert post(owner, checksum="forged").status_code == 400
    assert post(owner, content=b"x" * (10 * 1024 * 1024 + 1)).status_code == 400


def test_database_failure_removes_new_upload(owner, settings, tmp_path, monkeypatch):
    settings.MEDIA_ROOT = tmp_path

    def fail(*args, **kwargs):
        raise RuntimeError()

    monkeypatch.setattr(Document, "save_base", fail)
    with pytest.raises(RuntimeError):
        post(owner)
    assert not [f for f in tmp_path.rglob("*") if f.is_file()]
