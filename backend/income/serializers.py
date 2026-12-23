from rest_framework import serializers

from core.dates import BSDate, CalendarDate
from core.serializers import StrictRecordSerializer
from expenses.services import resolve_category

from .models import Income, IncomeCategory


class IncomeSerializer(StrictRecordSerializer):
    date = CalendarDate()
    date_bs = BSDate(source="date", read_only=True)
    income_code = serializers.CharField(read_only=True)
    category = serializers.CharField(max_length=100)
    attachment_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Income
        fields = (
            "id",
            "income_code",
            "date",
            "date_bs",
            "source",
            "amount",
            "category",
            "payment_method",
            "reference",
            "notes",
            "attachment_count",
            "created_at",
            "updated_at",
            "archived_at",
        )

    def validate_payment_method(self, value):
        return " ".join(value.split())

    def create(self, validated_data):
        validated_data["category"] = resolve_category(
            validated_data["category"], IncomeCategory
        )
        instance = super().create(validated_data)
        instance.attachment_count = 0
        return instance

    def update(self, instance, validated_data):
        if "category" in validated_data:
            validated_data["category"] = resolve_category(
                validated_data["category"], IncomeCategory
            )
        return super().update(instance, validated_data)


class IncomeCategorySerializer(StrictRecordSerializer):
    class Meta:
        model = IncomeCategory
        fields = ("name",)

    def validate_name(self, value):
        name = " ".join(value.split())
        if IncomeCategory.objects.filter(name__iexact=name).exists():
            raise serializers.ValidationError("Category already exists.")
        return name
