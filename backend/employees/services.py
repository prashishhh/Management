from django.db.models import Q
from rest_framework.exceptions import ValidationError

from payroll.services import check_history

from .models import Department, Employee, Leave, Position


def resolve_directory(values):
    for key, model in (("department", Department), ("designation", Position)):
        if key in values:
            name = " ".join(values[key].split())
            existing = model.objects.filter(name__iexact=name).order_by("name").first()
            values[key] = existing or model.objects.create(name=name)


def check_identity(employee, kind, number):
    if bool(kind) != bool(number):
        raise ValidationError(
            {
                "identification_number": "Provide both identification type and number or clear both."
            }
        )
    if (
        number
        and Employee.objects.exclude(pk=employee.pk)
        .filter(identification_type=kind, identification_number=number)
        .exists()
    ):
        raise ValidationError(
            {"identification_number": "This identification is already registered."}
        )


def check_employment(employee, joined, left, active):
    if left and (active or left < joined):
        raise ValidationError(
            {
                "left_on": "A departure requires inactive status and cannot precede joining."
            }
        )
    if employee.pk:
        check_history(employee, joined, left)
        outside = Q(start_on__lt=joined)
        if left:
            outside |= Q(end_on__gt=left)
        if employee.leaves.filter(outside, archived_at=None).exists():
            raise ValidationError(
                "Employment dates would exclude existing leave records."
            )


def check_leave(employee, start, end, status, pk=None):
    if employee.archived_at:
        raise ValidationError(
            {"employee": "Restore the employee before changing leave."}
        )
    if start > end:
        raise ValidationError({"end_on": "Leave cannot end before it starts."})
    if start < employee.joined_on or (employee.left_on and end > employee.left_on):
        raise ValidationError("Leave falls outside the employment period.")
    if not employee.active and not employee.left_on:
        raise ValidationError(
            {"employee": "Provide a departure date before recording historical leave."}
        )
    if (
        status != Leave.Status.REJECTED
        and employee.leaves.filter(
            archived_at=None, start_on__lte=end, end_on__gte=start
        )
        .exclude(pk=pk)
        .exclude(status=Leave.Status.REJECTED)
        .exists()
    ):
        raise ValidationError("Leave overlaps an existing pending or approved period.")
