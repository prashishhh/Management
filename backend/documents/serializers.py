from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied

from core.serializers import StrictRecordSerializer

from .models import Document
from .services import MAX_BYTES, decode, store_document


class DocumentSerializer(StrictRecordSerializer):
    file = serializers.FileField(write_only=True)

    class Meta:
        model = Document
        fields = (
            "id",
            "title",
            "category",
            "description",
            "file",
            "filename",
            "checksum",
            "employee",
            "expense",
            "letter",
            "income",
            "created_at",
            "updated_at",
            "archived_at",
        )

    def to_internal_value(self, data):
        if (
            hasattr(data, "keys")
            and not self.context["request"].user.is_superuser
            and {"employee", "income"} & set(data.keys())
        ):
            raise PermissionDenied()
        if (
            self.instance
            and hasattr(data, "keys")
            and set(data.keys()) - {"title", "category", "description"}
        ):
            raise serializers.ValidationError(
                {
                    "non_field_errors": [
                        "Only title, category and description can be edited."
                    ]
                }
            )
        return super().to_internal_value(data)

    def validate_file(self, file):
        if file.size > MAX_BYTES:
            raise serializers.ValidationError("File exceeds 10 MiB.")
        try:
            decode(file.name, file.read())
        finally:
            file.seek(0)
        return file

    def validate(self, attrs):
        if self.instance:
            return attrs
        parents = [
            attrs[key]
            for key in ("employee", "expense", "letter", "income")
            if attrs.get(key)
        ]
        if len(parents) > 1 or any(parent.archived_at for parent in parents):
            raise serializers.ValidationError("Link to at most one active record.")
        if not self.context["request"].user.is_superuser and not parents:
            raise PermissionDenied()
        return attrs

    def create(self, validated_data):
        return store_document(validated_data)
