from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.permissions import DirectoryAccess, OwnerOnly
from core.views import RecordViewSet
from employees.filters import DirectorySearch, EmployeeFilter
from employees.models import Department, Employee, Position
from employees.serializers.profiles import DirectorySerializer, EmployeeSerializer


@extend_schema_view(
    list=extend_schema(
        parameters=[
            OpenApiParameter("department"),
            OpenApiParameter("designation"),
            OpenApiParameter("active", bool),
            OpenApiParameter("archived", bool),
            OpenApiParameter(
                "from",
                description="Owner only. Inclusive joining date in AD or BS:YYYY-MM-DD.",
            ),
            OpenApiParameter(
                "to",
                description="Owner only. Inclusive joining date in AD or BS:YYYY-MM-DD.",
            ),
        ]
    )
)
class EmployeeViewSet(RecordViewSet):
    queryset = Employee.objects.select_related("department", "designation", "photo")
    serializer_class = EmployeeSerializer
    filter_backends = (EmployeeFilter, DirectorySearch)
    search_fields = ("full_name", "department__name", "designation__name")
    permission_classes = (DirectoryAccess,)

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.is_superuser:
            return queryset
        return queryset.select_related(None).only(
            "id", "full_name", "department_id", "designation_id", "active"
        )

    def get_serializer_class(self):
        if getattr(self, "swagger_fake_view", False) or self.request.user.is_superuser:
            return EmployeeSerializer
        return DirectorySerializer

    def log(self, record, action, **changes):
        for key, snapshot in changes.items():
            snapshot = changes[key] = dict(snapshot)
            if "identification_number" in snapshot:
                snapshot["has_identification"] = bool(
                    snapshot.pop("identification_number")
                )
        super().log(record, action, **changes)

    @extend_schema(responses=dict)
    @action(
        detail=False,
        url_path="choices",
        permission_classes=(OwnerOnly,),
        filter_backends=[],
        pagination_class=None,
    )
    def choices(self, request):
        return Response(
            {
                "departments": list(
                    Department.objects.order_by("name").values_list("name", flat=True)
                ),
                "positions": list(
                    Position.objects.order_by("name").values_list("name", flat=True)
                ),
            }
        )
