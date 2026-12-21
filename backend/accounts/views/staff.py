from django.db import transaction
from rest_framework import mixins, viewsets

from accounts.models import User
from accounts.permissions import OwnerOnly
from accounts.serializers import StaffSerializer
from accounts.services import audit_account, revoke_sessions


class StaffViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    permission_classes = (OwnerOnly,)
    queryset = User.objects.filter(is_superuser=False).order_by("username")
    serializer_class = StaffSerializer
    http_method_names = ("get", "post", "patch", "options")

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        user = serializer.save()
        audit_account(self.request.user, user, "staff_create", after=serializer.data)

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        before = self.get_serializer(serializer.instance).data
        reset = "password" in serializer.validated_data
        user = serializer.save()
        if reset or not user.is_active:
            revoke_sessions(user)
        audit_account(
            self.request.user,
            user,
            "staff_update",
            before=before,
            after=serializer.data,
            password_reset=reset,
        )
