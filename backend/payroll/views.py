from django.db import transaction
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.permissions import OwnerOnly
from core.register import RegisterViewSet

from .models import PayrollEntry
from .serializers import PayrollEntrySerializer
from .services import validate_entry
from .statements import StatementRequest, statement


@extend_schema_view(
    list=extend_schema(
        parameters=[
            OpenApiParameter(key)
            for key in ("employee", "kind", "from", "to", "archived")
        ]
    )
)
class PayrollEntryViewSet(RegisterViewSet):
    queryset = PayrollEntry.objects.select_related("employee")
    serializer_class = PayrollEntrySerializer
    filter_fields = ("employee", "kind")
    search_fields = ("employee__full_name", "note", "reference")
    permission_classes = (OwnerOnly,)
    http_method_names = ("get", "post", "delete", "options")

    def get_queryset(self):
        return super().get_queryset().order_by("-date", "-pk")

    def get_object(self):
        record = super().get_object()
        if self.action == "restore":
            validate_entry(record)
        return record

    @extend_schema(parameters=[StatementRequest], responses=dict)
    @action(detail=False, pagination_class=None, filter_backends=[])
    @transaction.atomic
    def statement(self, request):
        query = StatementRequest(data=request.query_params)
        if any(
            key not in query.fields or len(values) != 1
            for key, values in request.query_params.lists()
        ):
            raise serializers.ValidationError(
                "Unknown or repeated statement parameter."
            )
        query.is_valid(raise_exception=True)
        return Response(statement(**query.validated_data))
