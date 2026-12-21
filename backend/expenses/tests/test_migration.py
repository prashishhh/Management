from decimal import Decimal

import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor


@pytest.mark.django_db(transaction=True)
def test_legacy_expense_and_receipt_links():
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    previous = [("expenses", "0001_initial"), ("documents", "0001_initial")]
    executor.migrate(previous)
    old = executor.loader.project_state(previous).apps
    try:
        Expense = old.get_model("expenses", "Expense")
        for title in ("One", "Two"):
            record = Expense.objects.create(
                title=title,
                category="Utilities",
                amount="12345.67",
                payment_method="Cash",
                date="2024-04-13",
            )
        old.get_model("documents", "Document").objects.create(
            expense=record, filename="receipt.pdf", file="documents/legacy"
        )
    finally:
        executor = MigrationExecutor(connection)
        executor.migrate(latest)
    current = executor.loader.project_state(latest).apps
    migrated = current.get_model("expenses", "Expense").objects.get(pk=record.pk)
    assert migrated.category.name == "Utilities"
    assert migrated.amount == Decimal("12345.67")
    assert migrated.document_set.get().filename == "receipt.pdf"
    assert current.get_model("expenses", "ExpenseCategory").objects.count() == 1
    connection.check_constraints()
