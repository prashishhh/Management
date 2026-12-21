from rest_framework import serializers

from core.dates import BSDate, CalendarDate
from core.serializers import StrictRecordSerializer
from expenses.models import Expense, ExpenseCategory
from expenses.services import resolve_category


class ExpenseSerializer(StrictRecordSerializer):
    date = CalendarDate()
    date_bs = BSDate(source="date", read_only=True)
    expense_code = serializers.CharField(read_only=True)
    category = serializers.CharField(max_length=100)
    receipt_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Expense
        fields = (
            "id",
            "expense_code",
            "date",
            "date_bs",
            "title",
            "amount",
            "category",
            "payment_method",
            "vendor",
            "description",
            "receipt_count",
            "created_at",
            "updated_at",
            "archived_at",
        )

    def validate_payment_method(self, value):
        return " ".join(value.split())

    def create(self, validated_data):
        validated_data["category"] = resolve_category(validated_data["category"])
        instance = super().create(validated_data)
        instance.receipt_count = 0
        return instance

    def update(self, instance, validated_data):
        if "category" in validated_data:
            validated_data["category"] = resolve_category(validated_data["category"])
        return super().update(instance, validated_data)


class CategorySerializer(StrictRecordSerializer):
    class Meta:
        model = ExpenseCategory
        fields = ("name",)

    def validate_name(self, value):
        name = " ".join(value.split())
        if ExpenseCategory.objects.filter(name__iexact=name).exists():
            raise serializers.ValidationError("Category already exists.")
        return name
