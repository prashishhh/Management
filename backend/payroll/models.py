from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from core.models import Record


class PayrollEntry(Record):
    class Kind(models.TextChoices):
        RATE = "rate", "Monthly salary"
        PAYMENT = "payment", "Salary payment"
        ADVANCE = "advance", "Advance"
        DEDUCTION = "deduction", "Deduction"

    employee = models.ForeignKey(
        "employees.Employee",
        on_delete=models.PROTECT,
        limit_choices_to={"archived_at__isnull": True},
    )
    kind = models.CharField(max_length=12, choices=Kind)
    date = models.DateField()
    amount = models.DecimalField(
        max_digits=14, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))]
    )
    note = models.TextField(blank=True)
    period_on = models.DateField()
    reference = models.CharField(max_length=120, blank=True)

    class Meta:
        indexes = (
            models.Index(
                fields=("employee", "period_on", "kind"), name="employee_period"
            ),
        )
        constraints = (
            models.CheckConstraint(
                condition=models.Q(amount__gt=0), name="positive_payroll_amount"
            ),
            models.UniqueConstraint(
                fields=("reference",),
                condition=~models.Q(reference="") & models.Q(archived_at=None),
                name="active_payroll_reference",
            ),
        )
