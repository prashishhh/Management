import unicodedata

from rest_framework import serializers

from core.dates import BSDate, CalendarDate
from core.serializers import StrictRecordSerializer

from .models import PayrollEntry
from .services import validate_entry


class PayrollEntrySerializer(StrictRecordSerializer):
    date = CalendarDate()
    date_bs = BSDate(source="date", read_only=True)
    period_on = CalendarDate(required=False)
    period_on_bs = BSDate(source="period_on", read_only=True)

    class Meta:
        model = PayrollEntry
        fields = (
            "id",
            "employee",
            "kind",
            "date",
            "date_bs",
            "period_on",
            "period_on_bs",
            "amount",
            "note",
            "reference",
            "created_at",
            "updated_at",
            "archived_at",
        )
        validators = ()

    def validate_reference(self, value):
        value = " ".join(unicodedata.normalize("NFKC", value).upper().split())
        if len(value) > 120:
            raise serializers.ValidationError("Reference too long.")
        return value

    def validate(self, attrs):
        attrs.setdefault("period_on", attrs["date"])
        validate_entry(PayrollEntry(**attrs))
        return attrs
