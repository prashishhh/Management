from rest_framework import serializers


class ReceiptBatch(serializers.Serializer):
    files = serializers.ListField(
        child=serializers.FileField(), allow_empty=False, max_length=10
    )
