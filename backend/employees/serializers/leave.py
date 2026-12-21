from rest_framework import serializers

from core.dates import BSDate, CalendarDate
from core.serializers import StrictRecordSerializer
from employees.models import Leave
from employees.services import check_leave


class LeaveSerializer(StrictRecordSerializer):
    start_on = CalendarDate()
    end_on = CalendarDate()
    start_on_bs = BSDate(source="start_on", read_only=True)
    end_on_bs = BSDate(source="end_on", read_only=True)
    days = serializers.IntegerField(read_only=True)

    class Meta:
        model = Leave
        fields = (
            "id",
            "employee",
            "category",
            "start_on",
            "start_on_bs",
            "end_on",
            "end_on_bs",
            "days",
            "status",
            "reason",
            "created_at",
            "updated_at",
            "archived_at",
        )

    def validate(self, attrs):
        leave = self.instance or Leave()
        employee = attrs["employee"] if "employee" in attrs else leave.employee
        if leave.pk and employee.pk != leave.employee_id:
            raise serializers.ValidationError(
                {"employee": "Leave cannot be transferred to another employee."}
            )
        check_leave(
            employee,
            attrs.get("start_on", leave.start_on),
            attrs.get("end_on", leave.end_on),
            attrs.get("status", leave.status),
            leave.pk,
        )
        return attrs
