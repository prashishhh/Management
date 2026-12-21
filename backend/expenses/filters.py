import re
from decimal import Decimal

from django.db.models import Exists, OuterRef
from drf_spectacular.utils import OpenApiParameter
from rest_framework import serializers
from rest_framework.filters import BaseFilterBackend, SearchFilter

from core.dates import CalendarDate
from documents.models import Document


class Bounds(serializers.Serializer):
    start = CalendarDate(required=False)
    end = CalendarDate(required=False)
    min_amount = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=Decimal("0"), required=False
    )
    max_amount = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=Decimal("0"), required=False
    )
    has_receipt = serializers.ChoiceField(choices=("true", "false"), required=False)
    archived = serializers.ChoiceField(choices=("true", "false"), required=False)
    category = serializers.CharField(max_length=100, required=False)
    payment_method = serializers.CharField(max_length=60, required=False)
    vendor = serializers.CharField(max_length=160, required=False)

    def validate(self, attrs):
        for lower, upper in (("start", "end"), ("min_amount", "max_amount")):
            if lower in attrs and upper in attrs and attrs[lower] > attrs[upper]:
                raise serializers.ValidationError({upper: "Range is reversed."})
        return attrs


class ExpenseFilter(BaseFilterBackend):
    def filter_queryset(self, request, queryset, view):
        action_key = {"list": "page", "summary": "calendar", "export": "type"}[
            view.action
        ]
        allowed = {
            *FILTER_NAMES,
            "has_receipt",
            "search",
            "archived",
            "format",
            action_key,
        }
        invalid = {
            key: "Unknown or repeated expense filter."
            for key, values in request.query_params.lists()
            if key not in allowed or len(values) != 1
        }
        if invalid:
            raise serializers.ValidationError(invalid)
        params = request.query_params.dict()
        for source, target in (("from", "start"), ("to", "end")):
            if source in params:
                params[target] = params.pop(source)
        bounds = Bounds(data=params)
        bounds.is_valid(raise_exception=True)
        values = bounds.validated_data
        if "has_receipt" in values:
            receipts = Document.objects.filter(
                expense_id=OuterRef("pk"), archived_at=None
            )
            queryset = queryset.filter(
                Exists(receipts)
                if values["has_receipt"] == "true"
                else ~Exists(receipts)
            )
        lookups = {
            "start": "date__gte",
            "end": "date__lte",
            "min_amount": "amount__gte",
            "max_amount": "amount__lte",
            "category": "category__name__iexact",
            "vendor": "vendor__icontains",
            "payment_method": "payment_method__iexact",
        }
        return queryset.filter(
            **{lookup: values[key] for key, lookup in lookups.items() if key in values}
        )


class ExpenseSearch(SearchFilter):
    def filter_queryset(self, request, queryset, view):
        code = re.fullmatch(
            r"EXP-([0-9]{1,19})", request.query_params.get("search", "").strip(), re.I
        )
        if code:
            return queryset.filter(pk=int(code[1]))
        return super().filter_queryset(request, queryset, view)


FILTER_NAMES = (
    "category",
    "vendor",
    "payment_method",
    "from",
    "to",
    "min_amount",
    "max_amount",
)
FILTERS = [OpenApiParameter(key) for key in FILTER_NAMES] + [
    OpenApiParameter("has_receipt", bool)
]
