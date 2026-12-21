from hashlib import sha256

import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

from core.testing_files import pdf_bytes


@pytest.mark.django_db(transaction=True)
def test_upgrade_preserves_old_letters_documents_and_payroll(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    previous = [
        ("documents", "0001_initial"),
        ("letters", "0001_initial"),
        ("payroll", "0001_initial"),
        ("employees", "0002_profiles_and_leave"),
        ("expenses", "0002_categories_and_amounts"),
    ]
    executor.migrate(previous)
    old = executor.loader.project_state(previous).apps
    try:
        letter = old.get_model("letters", "Letter").objects.create(
            direction="IN",
            reference="\uff21BC",
            party="Sample",
            subject="Test",
            status="Legacy",
            date="2024-04-13",
        )
        content = pdf_bytes()
        path = tmp_path / "documents" / "legacy"
        path.parent.mkdir()
        path.write_bytes(content)
        document = old.get_model("documents", "Document").objects.create(
            title="Archive",
            filename="legacy.pdf",
            file="documents/legacy",
            letter=letter,
            checksum=sha256(content).hexdigest(),
        )
        department = old.get_model("employees", "Department").objects.create(
            name="Operations"
        )
        position = old.get_model("employees", "Position").objects.create(name="Staff")
        employee = old.get_model("employees", "Employee").objects.create(
            full_name="Test",
            department=department,
            designation=position,
            joined_on="2024-01-01",
        )
        ledger = old.get_model("payroll", "PayrollEntry")
        for amount in ("1200.10", "1200.20"):
            ledger.objects.create(
                kind="rate", employee=employee, date="2024-04-01", amount=amount
            )
    finally:
        executor = MigrationExecutor(connection)
        executor.migrate(latest)
    from documents.models import Document
    from documents.services import verified_bytes
    from letters.models import Letter
    from letters.services import reserved
    from payroll.models import PayrollEntry

    row = Letter.objects.get(pk=letter.pk)
    assert (
        row.reference == letter.reference and row.status == "Legacy" and reserved("ABC")
    )
    migrated = Document.objects.get(pk=document.pk)
    assert migrated.letter_id == letter.pk and verified_bytes(migrated) == content
    history = PayrollEntry.objects.filter(employee_id=employee.pk).order_by("id")
    assert [str(p.amount) for p in history] == ["1200.10", "1200.20"]
    assert all(p.period_on == p.date for p in history)
    connection.check_constraints()
