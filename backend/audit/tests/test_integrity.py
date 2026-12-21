from pathlib import Path

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection

from audit.models import Event
from core.testing_files import pdf_bytes
from documents.models import Document
from expenses.models import Expense

CHECK = "/api/v1/audit/integrity/"


@pytest.fixture(autouse=True)
def isolated_files(tmp_path, settings):
    settings.MEDIA_ROOT = tmp_path


@pytest.fixture
def sample(owner, staff, employee):
    day = "2024-06-01"
    employee_id = employee["id"]

    def register(module, data):
        response = owner.post(f"/api/v1/{module}/", data)
        assert response.status_code == 201, response.content
        return response.json()["id"]

    register(
        "employee-leaves",
        {"employee": employee_id, "start_on": day, "end_on": day, "category": "Annual"},
    )
    register(
        "payroll",
        {"employee": employee_id, "kind": "rate", "date": day, "amount": "5000.00"},
    )
    register(
        "letters",
        {"direction": "OUT", "date": day, "party": "External", "subject": "Test"},
    )
    expense = register(
        "expenses",
        {
            "title": "Travel",
            "vendor": "Example",
            "date": day,
            "amount": "71.15",
            "payment_method": "Cash",
            "category": "Office",
        },
    )
    doc = register(
        "documents",
        {
            "title": "Receipt",
            "category": "Receipt",
            "expense": expense,
            "file": SimpleUploadedFile("a.pdf", pdf_bytes()),
        },
    )
    assert staff.get(f"/api/v1/documents/{doc}/download/").status_code == 200
    return Document.objects.get(pk=doc)


def test_clean_including_archives(owner, staff, sample):
    assert staff.get(CHECK).status_code == 403
    for step in ("active", "archive", "restore"):
        detail = f"/api/v1/documents/{sample.pk}/"
        if step == "archive":
            assert owner.delete(detail).status_code == 204
        if step == "restore":
            assert owner.post(detail + "restore/").status_code == 200
        before = Event.objects.count()
        data = owner.get(CHECK).json()
        assert data["issues"] == [] and data["status"] == "ok"
        assert data["files_checked"] == 1 and data["records_checked"] == 6
        assert Event.objects.count() == before


def test_damaged_files_are_reported_without_removal(owner, sample):
    owner.delete(f"/api/v1/documents/{sample.pk}/")
    path = Path(sample.file.path)
    path.write_bytes(b"broken")
    orphan = path.with_name("unlinked")
    orphan.write_bytes(b"do not delete")
    data = owner.get(CHECK).json()
    assert data["status"] == "review"
    assert {issue["issue"] for issue in data["issues"]} == {
        "checksum_mismatch",
        "unlinked_file",
    }
    assert path.read_bytes() == b"broken" and orphan.read_bytes() == b"do not delete"
    path.rename(path.with_name("moved"))
    assert "missing_file" in [
        item["issue"] for item in owner.get(CHECK).json()["issues"]
    ]


def test_unaudited_change(owner, sample):
    Expense.objects.filter(pk=sample.expense_id).update(title="Changed without audit")
    result = owner.get(CHECK).json()
    assert result["issues"] == [
        {
            "resource": "expenses.expense",
            "id": sample.expense_id,
            "issue": "snapshot_mismatch",
            "fields": ["title"],
        }
    ]
    assert "Changed without audit" not in str(result)


def test_accidental_hard_delete_blocked(sample):
    with pytest.raises(ValueError):
        sample.delete()
    with pytest.raises(ValueError):
        Document.objects.all().delete()
    assert Document.objects.filter(pk=sample.pk).exists()


def test_missing_row_detected(owner, sample):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM documents_document WHERE id=%s", [sample.pk])
    result = owner.get(CHECK).json()
    assert {issue["issue"] for issue in result["issues"]} == {
        "missing_record",
        "unlinked_file",
    }


def test_employee_archive_never_records_identification_number(owner, employee):
    path = f"/api/v1/employees/{employee['id']}/"
    assert (
        owner.patch(
            path, {"identification_type": "ID", "identification_number": "ABC-123"}
        ).status_code
        == 200
    )
    assert owner.delete(path).status_code == 204
    assert owner.post(path + "restore/").json()["identification_number"] == "ABC-123"
    assert "ABC-123" not in str(owner.get("/api/v1/audit/").json())
    assert owner.get(CHECK).json()["status"] == "ok"


def test_redirected_document_folder_is_not_used(owner, sample, tmp_path):
    folder = Path(sample.file.path).parent
    moved = tmp_path / "redirected"
    folder.rename(moved)
    (moved / "unrelated").write_bytes(b"not a managed document")
    folder.symlink_to(moved, target_is_directory=True)
    result = owner.get(CHECK).json()
    assert result["status"] == "review"
    assert "unrelated" not in str(result)
    assert owner.get(f"/api/v1/documents/{sample.pk}/download/").status_code == 409
    response = owner.post(
        "/api/v1/documents/",
        {
            "title": "New",
            "category": "Legal",
            "file": SimpleUploadedFile("new.pdf", pdf_bytes()),
        },
    )
    assert response.status_code == 409
    assert len(list(moved.iterdir())) == 2
