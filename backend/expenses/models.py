from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from core.models import Record


class ExpenseCategory(models.Model):
    name = models.CharField(max_length=100, primary_key=True)

    def __str__(self):
        return self.name


class Expense(Record):
    title = models.CharField(max_length=180)
    amount = models.DecimalField(
        max_digits=14, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))]
    )
    date = models.DateField()
    category = models.ForeignKey(ExpenseCategory, on_delete=models.PROTECT)
    vendor = models.CharField(max_length=160, blank=True)
    payment_method = models.CharField(max_length=60)
    description = models.TextField(blank=True)

    class Meta:
        constraints = (
            models.CheckConstraint(
                condition=models.Q(
                    amount__gte=Decimal("0.01"), amount__lte=Decimal("999999999999.99")
                ),
                name="expense_valid_amount",
            ),
        )
        indexes = (
            models.Index(
                fields=["archived_at", "-date", "-id"], name="expense_register"
            ),
        )

    @property
    def expense_code(self) -> str:
        return f"EXP-{self.pk:05d}"
