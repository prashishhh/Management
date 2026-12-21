from django.http import HttpResponse
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import OwnerOnly
from audit.services import record_event
from expenses.exports import XLSX_TYPE

from .exports import pdf_report, workbook
from .periods import Period
from .services import build_report

PERIOD_PARAMS = [
    OpenApiParameter("from"),
    OpenApiParameter("to"),
    OpenApiParameter("calendar", enum=["AD", "BS"]),
]


class SummaryView(APIView):
    permission_classes = (OwnerOnly,)

    @extend_schema(parameters=PERIOD_PARAMS, responses=dict)
    def get(self, request):
        return Response(build_report(Period.parse(request.query_params)))


class ReportExportView(APIView):
    permission_classes = (OwnerOnly,)

    @extend_schema(
        parameters=[
            *PERIOD_PARAMS,
            OpenApiParameter("type", enum=["pdf", "xlsx"], required=True),
        ],
        responses={(200, XLSX_TYPE): bytes, (200, "application/pdf"): bytes},
    )
    def get(self, request):
        kind = request.query_params.get("type")
        if kind not in ("pdf", "xlsx"):
            raise ValidationError({"type": "Choose pdf or xlsx."})
        period = Period.parse(request.query_params, export=True)
        data = build_report(period)
        render, mime = (
            (pdf_report, "application/pdf") if kind == "pdf" else (workbook, XLSX_TYPE)
        )
        filename = f"office-{period.start}-{period.end}.{kind}"
        response = HttpResponse(
            render(data),
            content_type=mime,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
        record_event(
            request,
            "reports.summary",
            "export",
            file_type=kind,
            start=str(period.start),
            end=str(period.end),
            calendar=period.calendar,
        )
        return response
