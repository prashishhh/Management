import re

import nepali_datetime
from rest_framework import serializers


class CalendarDate(serializers.DateField):
    """Accept ISO AD or BS:YYYY-MM-DD. Always return ISO AD."""

    def to_internal_value(self, value):
        try:
            if isinstance(value, str) and value.startswith("BS:"):
                if not re.fullmatch(r"BS:[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
                    raise ValueError
                return nepali_datetime.date(
                    *map(int, value[3:].split("-"))
                ).to_datetime_date()
            day = super().to_internal_value(value)
            nepali_datetime.date.from_datetime_date(day)
            return day
        except (ValueError, OverflowError, IndexError, TypeError):
            raise serializers.ValidationError(
                "Invalid date or outside supported BS range."
            )


class BSDate(serializers.CharField):
    def to_representation(self, value):
        return nepali_datetime.date.from_datetime_date(value).isoformat()
