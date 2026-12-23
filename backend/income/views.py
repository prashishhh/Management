"""Owner-only income register. It mirrors expenses and shares its building blocks."""

from django.db.models import Count, Q
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser

from accounts.permissions import OwnerOnly
from core.views import RecordViewSet
from documents.serializers import DocumentSerializer
from expenses.exports import Layout
from expenses.filters import LedgerFilter, LedgerSearch, filter_parameters
from expenses.serializers.receipts import ReceiptBatch
from expenses.views.categories import CategoryViewSet
from expenses.views.entries import SummaryActions
from expenses.views.exports import ExportActions
from expenses.views.receipts import attach_files

from .models import Income, IncomeCategory
from .serializers import IncomeCategorySerializer, IncomeSerializer


class IncomeFilter(LedgerFilter):
    parent = "income"
    files_param = "has_attachment"
    text_param = "source"


class IncomeSearch(LedgerSearch):
    prefix = "INC"


FILTERS = filter_parameters(IncomeFilter)
INCOME_LAYOUT = Layout(
    name="Income",
    heading="Income register",
    columns=(
        "Income ID",
        "Date (AD)",
        "Date (BS)",
        "Received from",
        "Category",
        "Reference",
        "Payment",
        "Files",
        "Amount (NPR)",
    ),
    fields=(
        "income_code",
        "source",
        "category_id",
        "reference",
        "payment_method",
        "attachment_count",
    ),
    text_label="Notes",
    text_field="notes",
)


@extend_schema_view(
    list=extend_schema(parameters=[*FILTERS, OpenApiParameter("archived", bool)]),
    summary=extend_schema(parameters=FILTERS),
    export=extend_schema(parameters=FILTERS),
)
class IncomeViewSet(ExportActions, SummaryActions, RecordViewSet):
    queryset = Income.objects.select_related("category").annotate(
        attachment_count=Count("document", filter=Q(document__archived_at=None))
    )
    serializer_class = IncomeSerializer
    permission_classes = (OwnerOnly,)
    filter_backends = (IncomeFilter, IncomeSearch)
    search_fields = (
        "source",
        "category__name",
        "reference",
        "notes",
        "payment_method",
    )
    export_layout = INCOME_LAYOUT
    export_name = "income"

    @extend_schema(request=ReceiptBatch, responses={201: DocumentSerializer(many=True)})
    @action(detail=True, methods=["post"], parser_classes=(MultiPartParser,))
    def attachments(self, request, pk=None):
        return attach_files(self, request, "income", "Income attachment")


class IncomeCategoryViewSet(CategoryViewSet):
    queryset = IncomeCategory.objects.order_by("name")
    serializer_class = IncomeCategorySerializer
    permission_classes = (OwnerOnly,)
