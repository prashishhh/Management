from django.db.models import Count, Q
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.response import Response

from core.views import RecordViewSet
from expenses.filters import FILTERS, ExpenseFilter, ExpenseSearch
from expenses.models import Expense
from expenses.serializers.entries import ExpenseSerializer
from expenses.services import summary

from .exports import ExportActions
from .receipts import ReceiptActions


class SummaryActions:
    """Newest-first ordering, active-only reports and totals for a money register."""

    def get_queryset(self):
        return super().get_queryset().order_by("-date", "-pk")

    def filter_queryset(self, queryset):
        if self.action not in ("list", "summary", "export"):
            return queryset
        if (
            self.action != "list"
            and "archived" in self.request.query_params
            and self.request.query_params["archived"] != "false"
        ):
            raise serializers.ValidationError(
                {"archived": "Reports only include active expenses."}
            )
        return super().filter_queryset(queryset)

    @extend_schema(
        parameters=[
            *FILTERS,
            OpenApiParameter("calendar", enum=["AD", "BS"]),
            OpenApiParameter("search"),
        ],
        responses=dict,
    )
    @action(detail=False, pagination_class=None)
    def summary(self, request):
        calendar = request.query_params.get("calendar", "AD").upper()
        if calendar not in {"AD", "BS"}:
            raise serializers.ValidationError({"calendar": "Choose AD or BS."})
        return Response(summary(self.filter_queryset(self.get_queryset()), calendar))


@extend_schema_view(
    list=extend_schema(parameters=[*FILTERS, OpenApiParameter("archived", bool)])
)
class ExpenseViewSet(ExportActions, ReceiptActions, SummaryActions, RecordViewSet):
    queryset = Expense.objects.select_related("category").annotate(
        receipt_count=Count("document", filter=Q(document__archived_at=None))
    )
    serializer_class = ExpenseSerializer
    filter_backends = (ExpenseFilter, ExpenseSearch)
    search_fields = (
        "title",
        "category__name",
        "vendor",
        "description",
        "payment_method",
    )
