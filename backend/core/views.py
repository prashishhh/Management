from django.db import transaction
from django.utils.timezone import now
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from audit.services import record_event


class RecordViewSet(viewsets.ModelViewSet):
    def get_queryset(self):
        archived = self.action == "restore" or (
            self.action == "list"
            and self.request.query_params.get("archived") == "true"
        )
        if archived and not self.request.user.is_superuser:
            raise PermissionDenied()
        return (
            super()
            .get_queryset()
            .filter(archived_at__isnull=not archived)
            .order_by("-pk")
        )

    def log(self, record, action, **changes):
        record_event(
            self.request, record._meta.label_lower, action, record.pk, **changes
        )

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        self.log(serializer.save(), "create", after=serializer.data)

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        before = self.get_serializer(serializer.instance).data
        self.log(serializer.save(), "update", before=before, after=serializer.data)

    @transaction.atomic
    def destroy(self, request, *args, **kwargs):
        if not request.user.is_superuser:
            raise PermissionDenied()
        record = self.get_object()
        before = self.get_serializer(record).data
        record.archived_at = now()
        record.save()
        self.log(
            record, "archive", before=before, after=self.get_serializer(record).data
        )
        return Response(status=204)

    @extend_schema(request=None)
    @action(detail=True, methods=["post"])
    @transaction.atomic
    def restore(self, request, pk=None):
        if not request.user.is_superuser:
            raise PermissionDenied()
        record = self.get_object()
        before = self.get_serializer(record).data
        record.archived_at = None
        record.save()
        self.log(
            record, "restore", before=before, after=self.get_serializer(record).data
        )
        return Response(self.get_serializer(record).data)
