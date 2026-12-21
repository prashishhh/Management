import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor


@pytest.mark.django_db(transaction=True)
def test_existing_records_keep_relationships():
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    previous = [
        ("employees", "0001_initial"),
        ("documents", "0001_initial"),
        ("payroll", "0001_initial"),
    ]
    executor.migrate(previous)
    old = executor.loader.project_state(previous).apps
    try:
        for name in ("One", "Two"):
            employee = old.get_model("employees", "Employee").objects.create(
                full_name=name,
                department="Finance",
                designation="Associate",
                address="Original address",
                joined_on="2022-01-01",
                active=False,
            )
        old.get_model("documents", "Document").objects.create(
            employee=employee, file="documents/legacy", filename="letter.pdf"
        )
        old.get_model("payroll", "PayrollEntry").objects.create(
            employee=employee, kind="rate", amount="123.45", date="2023-03-01"
        )
    finally:
        executor = MigrationExecutor(connection)
        executor.migrate(latest)
    apps = executor.loader.project_state(latest).apps
    current = apps.get_model("employees", "Employee").objects.get(pk=employee.pk)
    assert current.address == "Original address" and not current.active
    assert (
        current.department.name == "Finance" and current.designation.name == "Associate"
    )
    assert current.document_set.get().filename == "letter.pdf"
    assert str(current.payrollentry_set.get().amount) == "123.45"
    assert apps.get_model("employees", "Department").objects.count() == 1
    connection.check_constraints()
