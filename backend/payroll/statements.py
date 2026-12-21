import re
from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

import nepali_datetime
from rest_framework import serializers

from core.dates import CalendarDate
from core.serializers import RecordRelation
from employees.models import Employee

from .models import PayrollEntry


class StatementRequest(serializers.Serializer):
    employee = RecordRelation(queryset=Employee.objects.all())
    month = serializers.CharField()
    prorate = serializers.ChoiceField(choices=("none", "calendar"), default="none")

    def validate_month(self, value):
        if not re.fullmatch(r"(BS:)?[0-9]{4}-[0-9]{2}", value):
            raise serializers.ValidationError("Expected YYYY-MM or BS:YYYY-MM.")
        start = CalendarDate().run_validation(value + "-01")
        use_bs = value.startswith("BS:")
        end = start
        for _ in range(32):
            if use_bs and end == nepali_datetime.date.max.to_datetime_date():
                break
            following = end + timedelta(days=1)
            day = (
                nepali_datetime.date.from_datetime_date(following)
                if use_bs
                else following
            )
            if day.day == 1:
                break
            end = following
        CalendarDate().run_validation(end.isoformat())
        return start, end


def salary_for_period(employee, start, end, rates, prorate):
    first = max(employee.joined_on, start)
    last = min(employee.left_on or end, end)
    if first > last:
        return None, "outside_employment"
    if not employee.active and not employee.left_on:
        return None, "missing_departure_date"
    effective = None
    changes = {}
    for row in rates:
        if row.date <= first:
            effective = row.date
        changes.setdefault(row.date, []).append(row)
    if effective is None:
        return None, "missing_rate"
    relevant = [day for day in changes if day >= effective and day <= last]
    if any(len(changes[day]) != 1 for day in relevant):
        return None, "conflicting_rates"
    if first == start and last == end and len(relevant) == 1:
        return changes[effective][0].amount, "full_month"
    if prorate != "calendar":
        return None, "proration_required"
    weighted = Decimal("0")
    day = first
    while day <= last:
        if day in changes:
            effective = day
        weighted += changes[effective][0].amount
        day += timedelta(days=1)
    gross = weighted / ((end - start).days + 1)
    return gross.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP), "calendar_days"


def statement(employee, month, prorate):
    start, end = month
    entries = PayrollEntry.objects.filter(employee=employee, archived_at=None)
    rates = entries.filter(kind="rate", date__lte=end).order_by("date", "pk")
    gross, basis = salary_for_period(employee, start, end, rates, prorate)
    totals = {key: Decimal("0.00") for key in ("payment", "deduction", "advance")}
    ids = []
    for row in (
        entries.filter(period_on__range=(start, end))
        .exclude(kind="rate")
        .order_by("date", "pk")
    ):
        totals[row.kind] += row.amount
        ids.append(row.pk)
    net = None if gross is None else gross - totals["advance"] - totals["deduction"]
    return {
        "employee": employee.pk,
        "start": start,
        "end": end,
        "basis": basis,
        "entry_ids": ids,
        "gross_npr": str(gross) if gross is not None else None,
        "deductions_npr": str(totals["deduction"]),
        "advances_npr": str(totals["advance"]),
        "paid_npr": str(totals["payment"]),
        "net_npr": str(net) if net is not None else None,
        "balance_npr": str(net - totals["payment"]) if net is not None else None,
    }
