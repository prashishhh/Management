from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from core.models import Record


class IncomeCategory(models.Model):
    name = models.CharField(max_length=100, primary_key=True)

    def __str__(self):
        return self.name


class Income(Record):
    source = models.CharField(max_length=180)
    amount = models.DecimalField(
        max_digits=14, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))]
    )
    date = models.DateField()
    category = models.ForeignKey(IncomeCategory, on_delete=models.PROTECT)
    payment_method = models.CharField(max_length=60)
    reference = models.CharField(max_length=160, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        constraints = (
            models.CheckConstraint(
                condition=models.Q(
                    amount__gte=Decimal("0.01"), amount__lte=Decimal("999999999999.99")
                ),
                name="income_valid_amount",
            ),
        )
        indexes = (
            models.Index(
                fields=["archived_at", "-date", "-id"], name="income_register"
            ),
        )

    @property
    def income_code(self) -> str:
        return f"INC-{self.pk:05d}"
