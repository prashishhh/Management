from rest_framework import serializers

from .models import Event


class EventSerializer(serializers.ModelSerializer):
    changed_fields = serializers.SerializerMethodField()

    def get_changed_fields(self, event) -> list[str]:
        before = event.changes.get("before")
        after = event.changes.get("after")
        if not isinstance(before, dict) or not isinstance(after, dict):
            return []
        return sorted(
            name
            for name in (before.keys() | after.keys()) - {"updated_at"}
            if before.get(name) != after.get(name)
        )

    class Meta:
        model = Event
        fields = (
            "id",
            "actor",
            "actor_name",
            "resource",
            "record_id",
            "action",
            "occurred_at",
            "reason",
            "changes",
            "changed_fields",
        )
