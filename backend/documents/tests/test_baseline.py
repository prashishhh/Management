from django.core.files.uploadedfile import SimpleUploadedFile

from core.testing_files import pdf_bytes
from documents.models import Document


def test_private_file(owner, staff, employee):
    url = "/api/v1/documents/"
    data = {"title": "Agreement", "category": "HR", "employee": employee["id"]}
    assert (
        owner.post(
            url, dict(data, file=SimpleUploadedFile("a.pdf", b"invalid"))
        ).status_code
        == 400
    )
    result = owner.post(url, dict(data, file=SimpleUploadedFile("a.pdf", pdf_bytes())))
    assert result.status_code == 201, result.content
    download = f"{url}{result.json()['id']}/download/"
    assert staff.get(download).status_code == 404
    assert b"".join(owner.get(download).streaming_content) == pdf_bytes()
    document = Document.objects.get()
    with open(document.file.path, "wb") as file:
        file.write(b"broken")
    assert owner.get(download).status_code == 409
    document.file.delete(save=False)
    assert owner.get(download).status_code == 404


def test_receipt_visibility_tracks_parent(staff, owner):
    expense = staff.post(
        "/api/v1/expenses/",
        {
            "title": "Bus",
            "date": "2024-04-13",
            "category": "Travel",
            "payment_method": "cash",
            "amount": "25",
        },
    ).json()
    url = "/api/v1/documents/"
    for number in range(2):
        response = staff.post(
            url,
            {
                "title": f"Ticket {number}",
                "category": "Receipt",
                "expense": expense["id"],
                "file": SimpleUploadedFile("receipt.pdf", pdf_bytes()),
            },
        )
        assert response.status_code == 201
    assert staff.get(url, {"expense": expense["id"]}).json()["count"] == 2
    assert owner.delete(f"/api/v1/expenses/{expense['id']}/").status_code == 204
    assert staff.get(url).json()["count"] == 0
    assert owner.get(url).json()["count"] == 2
