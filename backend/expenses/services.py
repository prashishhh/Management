from collections import defaultdict
from decimal import Decimal

import nepali_datetime

from .models import Expense, ExpenseCategory


def resolve_category(name, model=ExpenseCategory):
    # Writes run inside the register's IMMEDIATE transaction.
    name = " ".join(name.split())
    match = model.objects.filter(name__iexact=name).order_by("name").first()
    return match or model.objects.create(name=name)


def dashboard_totals(today, year_start, month_start, model=Expense):
    # SQLite SUM uses floating point. Read each fixed-precision value before adding.
    records = model.objects.filter(archived_at=None, date__range=(year_start, today))
    year = month = Decimal("0.00")
    for day, amount in records.values_list("date", "amount").iterator():
        year += amount
        if day >= month_start:
            month += amount
    return {"year_npr": str(year), "month_npr": str(month)}


def summary(records, calendar):
    groups = {
        key: defaultdict(Decimal)
        for key in ("monthly", "yearly", "categories", "payment_methods")
    }
    total = Decimal("0.00")
    count = 0
    for day, category, method, amount in records.values_list(
        "date", "category_id", "payment_method", "amount"
    ).iterator():
        if calendar == "BS":
            day = nepali_datetime.date.from_datetime_date(day)
        count += 1
        total += amount
        groups["monthly"][day.isoformat()[:7]] += amount
        groups["yearly"][str(day.year)] += amount
        groups["categories"][category] += amount
        groups["payment_methods"][method.casefold()] += amount
    return {
        "calendar": calendar,
        "count": count,
        "total_npr": str(total),
        **{
            key: {name: str(value) for name, value in sorted(group.items())}
            for key, group in groups.items()
        },
    }
