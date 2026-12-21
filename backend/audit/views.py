from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.filters import SearchFilter
from rest_framework.response import Response

from accounts.permissions import OwnerOnly
from core.filters import RegisterFilters

from .integrity import inspect_records
from .models import Event
from .serializers import EventSerializer


@extend_schema_view(
    list=extend_schema(
        parameters=[
            OpenApiParameter(key)
            for key in ("actor", "action", "resource", "record_id", "from", "to")
        ]
    )
)
class EventViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = (OwnerOnly,)
    queryset = Event.objects.order_by("-id")
    serializer_class = EventSerializer
    archive_filters = ()
    filter_backends = (RegisterFilters, SearchFilter)
    filter_fields = ("actor", "action", "resource", "record_id")
    search_fields = ("actor_name", "resource", "action", "reason")
    date_field = "occurred_at__date"

    def filter_queryset(self, queryset):
        if self.action != "list":
            return queryset
        return super().filter_queryset(queryset)

    @extend_schema(responses=dict)
    @action(detail=False, filter_backends=[], pagination_class=None)
    def integrity(self, request):
        return Response(inspect_records())
