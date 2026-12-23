from datetime import timedelta
from decimal import Decimal

import nepali_datetime
from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from backup.catalog import status as backup_status
from documents.access import visible_documents
from documents.models import Document
from employees.models import Employee, Leave
from expenses.models import Expense
from expenses.services import dashboard_totals
from income.models import Income
from letters.models import Letter
from payroll.models import PayrollEntry

from .periods import calendar_name, check_params, starts


def recent_amounts(queryset, *fields):
    rows = list(queryset.values("id", "date", "amount", *fields)[:5])
    for row in rows:
        row["amount"] = str(row["amount"])
    return rows


class DashboardView(APIView):
    @extend_schema(
        parameters=[OpenApiParameter("calendar", enum=["AD", "BS"])], responses=dict
    )
    @transaction.atomic
    def get(self, request):
        check_params(request.query_params, {"calendar"})
        calendar = calendar_name(request.query_params)
        today = timezone.localdate()
        letters = Letter.objects.filter(archived_at=None, date__lte=today)
        docs = visible_documents(
            Document.objects.filter(archived_at=None), request.user
        )
        expenses = Expense.objects.filter(archived_at=None, date__lte=today).order_by(
            "-date", "-pk"
        )
        data = {
            "date": today,
            "date_bs": nepali_datetime.date.from_datetime_date(today).isoformat(),
            "calendar": calendar,
            **dashboard_totals(today, *starts(today, calendar)),
            "employees": Employee.objects.filter(
                active=True, archived_at=None, joined_on__lte=today
            ).count(),
            "letters": letters.count(),
            "recent_expenses": recent_amounts(expenses, "title", "category"),
            "recent_letters": list(
                letters.order_by("-pk").values(
                    "id", "date", "direction", "subject", "reference", "status"
                )[:5]
            ),
            "recent_documents": list(
                docs.order_by("-pk").values("id", "title", "category", "created_at")[:5]
            ),
        }
        if request.user.is_superuser:
            upcoming = PayrollEntry.objects.filter(
                kind="payment",
                archived_at=None,
                employee__archived_at=None,
                date__gt=today,
                date__lte=today + timedelta(days=30),
            ).order_by("date", "pk")
            income = dashboard_totals(today, *starts(today, calendar), model=Income)
            data.update(
                income={
                    **income,
                    # Payroll is a separate ledger and is not part of the net.
                    **{
                        "net_" + key: str(Decimal(income[key]) - Decimal(data[key]))
                        for key in ("month_npr", "year_npr")
                    },
                },
                upcoming_payments=recent_amounts(
                    upcoming, "employee_id", "employee__full_name"
                ),
                pending_leave=Leave.objects.filter(
                    archived_at=None, employee__archived_at=None, status="pending"
                ).count(),
                backup=backup_status(request.office_store)
                if hasattr(request, "office_store")
                else {"status": "not_configured"},
            )
        return Response(data)
