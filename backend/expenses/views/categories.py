from django.db import transaction
from rest_framework import mixins, viewsets

from accounts.permissions import DirectoryAccess
from audit.services import record_event
from expenses.models import ExpenseCategory
from expenses.serializers.entries import CategorySerializer


class CategoryViewSet(
    mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet
):
    queryset = ExpenseCategory.objects.order_by("name")
    serializer_class = CategorySerializer
    permission_classes = (DirectoryAccess,)
    search_fields = ("name",)

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        category = serializer.save()
        record_event(
            self.request, category._meta.label_lower, "create", name=category.name
        )
