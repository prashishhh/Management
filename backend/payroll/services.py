from django.db.models import Q
from rest_framework.exceptions import ValidationError

from .models import PayrollEntry


def check_history(employee, joined, left):
    outside = Q(period_on__lt=joined) | Q(date__lt=joined)
    if left:
        outside |= Q(period_on__gt=left)
    if PayrollEntry.objects.filter(
        outside, employee=employee, archived_at=None
    ).exists():
        raise ValidationError(
            "Employment dates would exclude existing payroll history."
        )


def validate_entry(entry):
    employee = entry.employee
    if employee.archived_at:
        raise ValidationError(
            {"employee": "Restore the employee before recording payroll."}
        )
    if entry.date < employee.joined_on or entry.period_on < employee.joined_on:
        raise ValidationError({"date": "Payroll cannot predate employment."})
    if employee.left_on and entry.period_on > employee.left_on:
        raise ValidationError({"period_on": "Period falls after departure."})
    if not employee.active and not employee.left_on:
        raise ValidationError(
            {"employee": "Set a departure date before recording historical payroll."}
        )
    if entry.kind == PayrollEntry.Kind.RATE and entry.period_on != entry.date:
        raise ValidationError(
            {"period_on": "Salary changes take effect on their entry date."}
        )
    active = PayrollEntry.objects.filter(archived_at=None).exclude(pk=entry.pk)
    if entry.reference and active.filter(reference=entry.reference).exists():
        raise ValidationError(
            {"reference": "This transaction reference is already recorded."}
        )
    same = active.filter(employee=employee, date=entry.date, kind=entry.kind)
    if entry.kind == PayrollEntry.Kind.RATE and same.exists():
        raise ValidationError({"date": "A salary rate already exists for this date."})
    if (
        not entry.reference
        and same.filter(amount=entry.amount, period_on=entry.period_on).exists()
    ):
        raise ValidationError(
            {
                "reference": "Possible duplicate. Supply a distinct reference for a separate entry."
            }
        )
