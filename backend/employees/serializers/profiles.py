import re
from pathlib import Path

from rest_framework import serializers
from rest_framework.fields import empty

from core.dates import BSDate, CalendarDate
from core.serializers import StrictRecordSerializer
from employees.models import Employee
from employees.services import check_employment, check_identity, resolve_directory


class DirectorySerializer(serializers.ModelSerializer):
    employee_code = serializers.CharField(read_only=True)
    department = serializers.CharField(source="department_id", read_only=True)
    designation = serializers.CharField(source="designation_id", read_only=True)

    class Meta:
        model = Employee
        fields = (
            "id",
            "employee_code",
            "full_name",
            "department",
            "designation",
            "active",
        )


class EmploymentFlag(serializers.BooleanField):
    # An absent form checkbox is not an instruction to terminate employment.
    default_empty_html = empty


class EmployeeSerializer(StrictRecordSerializer):
    employee_code = serializers.CharField(read_only=True)
    department = serializers.CharField(max_length=120)
    designation = serializers.CharField(max_length=120)
    joined_on = CalendarDate()
    joined_on_bs = BSDate(source="joined_on", read_only=True)
    left_on = CalendarDate(allow_null=True, required=False)
    left_on_bs = BSDate(source="left_on", read_only=True, allow_null=True)
    active = EmploymentFlag(required=False)

    class Meta:
        model = Employee
        fields = (
            *DirectorySerializer.Meta.fields,
            "joined_on",
            "joined_on_bs",
            "left_on",
            "left_on_bs",
            "phone",
            "email",
            "address",
            "permanent_address",
            "identification_type",
            "identification_number",
            "photo",
            "created_at",
            "updated_at",
            "archived_at",
        )
        # Validate the optional pair after normalizing it, including PATCH requests.
        validators = ()

    def validate_phone(self, value):
        if value and (
            not re.fullmatch(r"\+?[0-9() .-]+", value)
            or not 3 <= len(re.findall(r"[0-9]", value)) <= 15
        ):
            raise serializers.ValidationError(
                "Enter a phone number with 3 to 15 digits."
            )
        return value

    def validate_photo(self, photo):
        if photo is not None and (
            not self.instance
            or photo.employee_id != self.instance.pk
            or photo.archived_at
            or Path(photo.filename).suffix.lower() not in {".png", ".jpg", ".jpeg"}
        ):
            raise serializers.ValidationError(
                "Choose an active image document belonging to this employee."
            )
        return photo

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if instance.photo_id and instance.photo.archived_at:
            data["photo"] = None
        return data

    def validate(self, attrs):
        employee = self.instance or Employee()
        for field in ("identification_type", "identification_number"):
            if field in attrs:
                attrs[field] = " ".join(attrs[field].split()).upper()
                if len(attrs[field]) > Employee._meta.get_field(field).max_length:
                    raise serializers.ValidationError({field: "Value too long."})
        check_identity(
            employee,
            attrs.get("identification_type", employee.identification_type),
            attrs.get("identification_number", employee.identification_number),
        )
        check_employment(
            employee,
            attrs.get("joined_on", employee.joined_on),
            attrs.get("left_on", employee.left_on),
            attrs.get("active", employee.active),
        )
        return attrs

    def create(self, validated_data):
        resolve_directory(validated_data)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        resolve_directory(validated_data)
        return super().update(instance, validated_data)
