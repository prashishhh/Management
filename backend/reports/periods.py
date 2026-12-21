from dataclasses import dataclass
from datetime import date

import nepali_datetime
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from core.dates import CalendarDate


def check_params(query, allowed):
    for key, values in query.lists():
        if key not in allowed or len(values) != 1:
            raise ValidationError({key: "Unknown or repeated parameter."})


def calendar_name(query):
    calendar = query.get("calendar", "AD").upper()
    if calendar not in ("AD", "BS"):
        raise ValidationError({"calendar": "Choose AD or BS."})
    return calendar


def starts(today, calendar):
    if calendar == "AD":
        return today.replace(month=1, day=1), today.replace(day=1)
    bs = nepali_datetime.date.from_datetime_date(today)
    return (
        bs.replace(month=1, day=1).to_datetime_date(),
        bs.replace(day=1).to_datetime_date(),
    )


@dataclass(frozen=True)
class Period:
    start: date
    end: date
    calendar: str

    @classmethod
    def parse(cls, query, export=False):
        allowed = {"from", "to", "calendar"}
        if export:
            allowed.add("type")
        check_params(query, allowed)
        calendar = calendar_name(query)
        if ("from" in query) != ("to" in query):
            raise ValidationError("Supply both from and to, or omit both.")
        if "from" not in query:
            end = timezone.localdate()
            return cls(starts(end, calendar)[1], end, calendar)
        start, end = (
            CalendarDate().run_validation(query[key]) for key in ("from", "to")
        )
        if end < start:
            raise ValidationError({"to": "Range is reversed."})
        return cls(start, end, calendar)
