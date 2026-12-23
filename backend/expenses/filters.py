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
    source = serializers.CharField(max_length=180, required=False)
    has_attachment = serializers.ChoiceField(choices=("true", "false"), required=False)

    def validate(self, attrs):
        for lower, upper in (("start", "end"), ("min_amount", "max_amount")):
            if lower in attrs and upper in attrs and attrs[lower] > attrs[upper]:
                raise serializers.ValidationError({upper: "Range is reversed."})
        return attrs


class LedgerFilter(BaseFilterBackend):
    """Shared by the expense and income registers."""

    parent = None
    files_param = None
    text_param = None

    @classmethod
    def names(cls):
        return (
            "category",
            cls.text_param,
            "payment_method",
            "from",
            "to",
            "min_amount",
            "max_amount",
        )

    def filter_queryset(self, request, queryset, view):
        action_key = {"list": "page", "summary": "calendar", "export": "type"}[
            view.action
        ]
        allowed = {
            *self.names(),
            self.files_param,
            "search",
            "archived",
            "format",
            action_key,
        }
        invalid = {
            key: f"Unknown or repeated {self.parent} filter."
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
        if self.files_param in values:
            files = Document.objects.filter(
                **{self.parent + "_id": OuterRef("pk")}, archived_at=None
            )
            queryset = queryset.filter(
                Exists(files) if values[self.files_param] == "true" else ~Exists(files)
            )
        lookups = {
            "start": "date__gte",
            "end": "date__lte",
            "min_amount": "amount__gte",
            "max_amount": "amount__lte",
            "category": "category__name__iexact",
            self.text_param: self.text_param + "__icontains",
            "payment_method": "payment_method__iexact",
        }
        return queryset.filter(
            **{lookup: values[key] for key, lookup in lookups.items() if key in values}
        )


class ExpenseFilter(LedgerFilter):
    parent = "expense"
    files_param = "has_receipt"
    text_param = "vendor"


class LedgerSearch(SearchFilter):
    prefix = None

    def filter_queryset(self, request, queryset, view):
        code = re.fullmatch(
            self.prefix + r"-([0-9]{1,19})",
            request.query_params.get("search", "").strip(),
            re.I,
        )
        if code:
            return queryset.filter(pk=int(code[1]))
        return super().filter_queryset(request, queryset, view)


class ExpenseSearch(LedgerSearch):
    prefix = "EXP"


def filter_parameters(backend):
    return [OpenApiParameter(key) for key in backend.names()] + [
        OpenApiParameter(backend.files_param, bool)
    ]


FILTERS = filter_parameters(ExpenseFilter)
