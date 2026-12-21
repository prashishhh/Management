from copy import copy

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from core.serializers import SingleValueFields

from .models import User


class UsernameField(serializers.CharField):
    def to_internal_value(self, data):
        # Match Django's normalization before length, format and uniqueness checks.
        return User.normalize_username(super().to_internal_value(data))


class PasswordField(serializers.CharField):
    def __init__(self, **kwargs):
        super().__init__(
            trim_whitespace=False, write_only=True, max_length=4096, **kwargs
        )

    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail("invalid")
        return super().to_internal_value(data)


class Credentials(SingleValueFields, serializers.Serializer):
    username = UsernameField(max_length=150)
    password = PasswordField()


class PasswordChange(SingleValueFields, serializers.Serializer):
    current_password = PasswordField()
    new_password = PasswordField()

    def validate(self, attrs):
        user = self.context["request"].user
        if not user.check_password(attrs["current_password"]):
            raise serializers.ValidationError(
                {"current_password": "Incorrect password."}
            )
        new = attrs["new_password"]
        if new == attrs["current_password"]:
            raise serializers.ValidationError(
                {"new_password": "Choose a different password."}
            )
        check_strength(new, user, "new_password")
        return attrs


def check_strength(password, user, field):
    from django.core.exceptions import ValidationError

    try:
        validate_password(password, user)
    except ValidationError as exc:
        raise serializers.ValidationError({field: exc.messages}) from exc


class Profile(serializers.ModelSerializer):
    role = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ("id", "username", "role")


class SessionInfo(serializers.Serializer):
    csrf = serializers.CharField()
    user = Profile(allow_null=True)


class StaffSerializer(SingleValueFields, serializers.ModelSerializer):
    password = PasswordField()
    is_active = serializers.BooleanField(default=True)

    class Meta:
        model = User
        fields = ("id", "username", "password", "is_active")

    def build_standard_field(self, field_name, model_field):
        field, kwargs = super().build_standard_field(field_name, model_field)
        return (UsernameField if field_name == "username" else field), kwargs

    def validate(self, attrs):
        if set(self.initial_data) - {"username", "password", "is_active"}:
            raise serializers.ValidationError(
                "Only username, password and is_active can be set."
            )
        if not attrs:
            raise serializers.ValidationError("No changes supplied.")
        if "password" in attrs:
            candidate = copy(self.instance) if self.instance else User()
            candidate.username = attrs.get("username", candidate.username)
            check_strength(attrs["password"], candidate, "password")
        return attrs

    def create(self, validated_data):
        return User.objects.create_user(**validated_data)

    def update(self, instance, validated_data):
        if "password" in validated_data:
            instance.set_password(validated_data.pop("password"))
        return super().update(instance, validated_data)
