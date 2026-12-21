from django.db.models import Count, Q
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view

from core.register import RegisterViewSet

from .models import Letter
from .serializers import LetterSerializer


@extend_schema_view(
    list=extend_schema(
        parameters=[
            OpenApiParameter(key)
            for key in ("direction", "status", "from", "to", "archived")
        ]
    )
)
class LetterViewSet(RegisterViewSet):
    queryset = Letter.objects.annotate(
        attachment_count=Count("document", filter=Q(document__archived_at=None))
    )
    serializer_class = LetterSerializer
    filter_fields = ("direction", "status")
    search_fields = ("reference", "sender_reference", "party", "subject", "remarks")
    http_method_names = ("get", "post", "patch", "delete", "options")

    def get_queryset(self):
        return super().get_queryset().order_by("-date", "-pk")
