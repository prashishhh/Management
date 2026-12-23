from django.http import HttpResponse
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError

from accounts.permissions import OwnerOnly
from audit.services import record_event
from expenses.exports import EXPENSES, XLSX_TYPE, pdf_report, workbook
from expenses.filters import FILTERS


class ExportActions:
    export_layout = EXPENSES
    export_name = "expenses"

    @extend_schema(
        parameters=[
            *FILTERS,
            OpenApiParameter("search"),
            OpenApiParameter("type", enum=["xlsx", "pdf"], required=True),
        ],
        responses={(200, XLSX_TYPE): bytes, (200, "application/pdf"): bytes},
    )
    @action(detail=False, permission_classes=(OwnerOnly,), pagination_class=None)
    def export(self, request):
        kind = request.query_params.get("type")
        if kind not in {"pdf", "xlsx"}:
            raise ValidationError({"type": "Choose pdf or xlsx."})
        data = self.filter_queryset(self.get_queryset()).iterator()
        build, media = (
            (pdf_report, "application/pdf") if kind == "pdf" else (workbook, XLSX_TYPE)
        )
        response = HttpResponse(
            build(data, self.export_layout),
            content_type=media,
            headers={
                "Content-Disposition": f'attachment; filename="{self.export_name}.{kind}"'
            },
        )
        record_event(request, f"reports.{self.export_name}", "export", file_type=kind)
        return response
