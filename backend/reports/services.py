from decimal import Decimal

from django.db import transaction
from django.db.models import Count

from documents.models import Document
from employees.models import Employee, Leave
from expenses.models import Expense
from expenses.services import summary
from income.models import Income
from letters.models import Letter
from payroll.models import PayrollEntry


def counts(queryset, field):
    return dict(
        queryset.values(field)
        .annotate(n=Count("pk"))
        .order_by(field)
        .values_list(field, "n")
    )


@transaction.atomic
def build_report(period):
    dates = (period.start, period.end)
    employees = Employee.objects.filter(archived_at=None)
    leaves = Leave.objects.filter(
        archived_at=None, start_on__lte=period.end, end_on__gte=period.start
    )
    expenses = Expense.objects.filter(archived_at=None, date__range=dates)
    income = Income.objects.filter(archived_at=None, date__range=dates)
    letters = Letter.objects.filter(archived_at=None, date__range=dates)
    documents = Document.objects.filter(archived_at=None, created_at__date__range=dates)
    payroll = PayrollEntry.objects.filter(archived_at=None, date__range=dates)
    totals = {kind: Decimal("0.00") for kind in ("payment", "advance", "deduction")}
    for kind, amount in (
        payroll.exclude(kind="rate").values_list("kind", "amount").iterator()
    ):
        totals[kind] += amount
    spent = summary(expenses, period.calendar)
    received = summary(income, period.calendar)
    return {
        "from": period.start.isoformat(),
        "to": period.end.isoformat(),
        "calendar": period.calendar,
        "expenses": spent,
        "income": received,
        # Income less expenses. Payroll is a separate ledger and stays out.
        "net_npr": str(Decimal(received["total_npr"]) - Decimal(spent["total_npr"])),
        "payroll_npr": {kind: str(total) for kind, total in totals.items()},
        "employees": {
            "joined": employees.filter(joined_on__range=dates).count(),
            "departed": employees.filter(left_on__range=dates).count(),
        },
        "leave_requests": counts(leaves, "status"),
        "letters": {
            "count": letters.count(),
            "direction": counts(letters, "direction"),
            "status": counts(letters, "status"),
        },
        "documents": {
            "count": documents.count(),
            "categories": counts(documents, "category"),
        },
    }
