from uuid import uuid4

from django.db import models

from core.models import Record


def storage_key(instance, filename):
    return f"documents/{uuid4().hex}"


class Document(Record):
    title = models.CharField(max_length=180)
    category = models.CharField(max_length=100)
    file = models.FileField(upload_to=storage_key)
    filename = models.CharField(max_length=255, editable=False)
    checksum = models.CharField(max_length=64, editable=False)
    employee = models.ForeignKey(
        "employees.Employee", null=True, blank=True, on_delete=models.PROTECT
    )
    expense = models.ForeignKey(
        "expenses.Expense", null=True, blank=True, on_delete=models.PROTECT
    )
    letter = models.ForeignKey(
        "letters.Letter", null=True, blank=True, on_delete=models.PROTECT
    )

    income = models.ForeignKey(
        "income.Income", null=True, blank=True, on_delete=models.PROTECT
    )

    description = models.TextField(blank=True)

    class Meta:
        constraints = (
            models.CheckConstraint(
                condition=(
                    models.Q(employee=None, expense=None, letter=None)
                    | models.Q(employee=None, expense=None, income=None)
                    | models.Q(employee=None, letter=None, income=None)
                    | models.Q(expense=None, letter=None, income=None)
                ),
                name="document_single_parent",
            ),
        )
