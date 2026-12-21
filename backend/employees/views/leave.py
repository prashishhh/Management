from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework.exceptions import ValidationError

from accounts.permissions import OwnerOnly
from core.register import RegisterViewSet
from employees.models import Leave
from employees.serializers.leave import LeaveSerializer
from employees.services import check_leave


@extend_schema_view(
    list=extend_schema(
        parameters=[
            OpenApiParameter("employee", int),
            OpenApiParameter("category"),
            OpenApiParameter("status", enum=Leave.Status.values),
            OpenApiParameter("archived", bool),
        ]
    )
)
class LeaveViewSet(RegisterViewSet):
    date_field = None
    queryset = Leave.objects.select_related("employee")
    permission_classes = (OwnerOnly,)
    serializer_class = LeaveSerializer
    filter_fields = ("employee", "category", "status")
    search_fields = ("employee__full_name", "category")

    def get_object(self):
        leave = super().get_object()
        if self.action == "destroy" and leave.employee.archived_at:
            raise ValidationError(
                {"employee": "Restore the employee before archiving leave."}
            )
        # Restore bypasses serializer validation. Recheck inside the archive transaction.
        if self.action == "restore":
            check_leave(
                leave.employee, leave.start_on, leave.end_on, leave.status, leave.pk
            )
        return leave
