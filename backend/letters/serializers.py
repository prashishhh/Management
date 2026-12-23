from rest_framework import serializers

from core.dates import BSDate, CalendarDate
from core.serializers import StrictRecordSerializer

from .models import Letter
from .services import register_letter

STATUSES = {
    "IN": ("Received", "In review", "Replied", "Closed"),
    "OUT": ("Draft", "Sent", "Delivered", "Cancelled"),
}
NEXT = {
    "Draft": {"Sent", "Cancelled"},
    "Sent": {"Delivered"},
    "Delivered": set(),
    "Cancelled": set(),
    "Received": {"In review", "Replied", "Closed"},
    "In review": {"Replied", "Closed"},
    "Replied": {"Closed"},
    "Closed": set(),
}


class LetterSerializer(StrictRecordSerializer):
    date = CalendarDate()
    date_bs = BSDate(source="date", read_only=True)
    reference = serializers.CharField(max_length=100, required=False)
    status = serializers.CharField(max_length=40, required=False)
    attachment_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Letter
        fields = (
            "id",
            "reference",
            "sender_reference",
            "direction",
            "party",
            "subject",
            "date",
            "date_bs",
            "status",
            "body",
            "remarks",
            "attachment_count",
            "created_at",
            "updated_at",
            "archived_at",
        )

    def validate(self, attrs):
        record = self.instance
        if record and {"direction", "reference", "date"} & attrs.keys():
            raise serializers.ValidationError("Registration details are immutable.")
        direction = record.direction if record else attrs["direction"]
        if direction == "OUT" and attrs.get("sender_reference"):
            raise serializers.ValidationError(
                {"sender_reference": "Only incoming letters have sender references."}
            )
        if direction == "IN" and attrs.get("body"):
            raise serializers.ValidationError(
                {"body": "Only outgoing letters have letter text."}
            )
        if len(attrs.get("body", "")) > 50000:
            raise serializers.ValidationError(
                {"body": "Use at most 50,000 characters."}
            )
        statuses = STATUSES[direction]
        if not record:
            attrs.setdefault("status", statuses[0])
        if "status" in attrs:
            target = attrs["status"].capitalize()
            if target not in statuses:
                raise serializers.ValidationError(
                    {"status": f"Choose one of {', '.join(statuses)}."}
                )
            if record:
                old = record.status.capitalize()
                if old in statuses and target != old and target not in NEXT[old]:
                    raise serializers.ValidationError(
                        {"status": "Invalid status change."}
                    )
            attrs["status"] = target
        if record and (
            (direction == "OUT" and record.status.capitalize() != "Draft")
            or record.status.capitalize() == "Closed"
        ):
            if any(
                attrs[key] != getattr(record, key)
                for key in ("party", "subject", "sender_reference", "body")
                if key in attrs
            ):
                raise serializers.ValidationError(
                    "Issued or closed letter details are fixed."
                )
        return attrs

    def create(self, validated_data):
        return register_letter(**validated_data)
