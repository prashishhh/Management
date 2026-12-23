import re

from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils.timezone import now
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from accounts.permissions import OwnerOnly
from core.register import RegisterViewSet
from documents.serializers import DocumentSerializer

from .letterhead import CATEGORY, current, letter_pdf, page_image
from .models import Letter
from .serializers import LetterSerializer


class LetterheadUpload(serializers.Serializer):
    file = serializers.FileField()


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

    @extend_schema(responses={(200, "application/pdf"): bytes})
    @action(detail=True)
    def pdf(self, request, pk=None):
        letter = self.get_object()
        if letter.direction != "OUT":
            raise serializers.ValidationError("Only outgoing letters can be printed.")
        data = letter_pdf(letter)
        self.log(letter, "export", file_type="pdf")
        name = re.sub(r"[^A-Za-z0-9._-]+", "-", letter.reference).strip("-.")
        return HttpResponse(
            data,
            content_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{name or "letter"}.pdf"'
            },
        )

    @extend_schema(
        request={"multipart/form-data": LetterheadUpload}, responses=DocumentSerializer
    )
    @action(
        detail=False,
        methods=["get", "post", "delete"],
        permission_classes=(OwnerOnly,),
        parser_classes=(MultiPartParser,),
        pagination_class=None,
    )
    def letterhead(self, request):
        """Show, replace or stop using the page behind letters and PDF exports."""
        if not request.user.is_superuser:
            raise PermissionDenied()
        context = self.get_serializer_context()
        if request.method == "GET":
            found = current()
            return Response(
                {
                    "letterhead": found
                    and DocumentSerializer(found, context=context).data
                }
            )
        saved = None
        try:
            with transaction.atomic():
                if request.method == "POST":
                    upload = LetterheadUpload(data=request.data)
                    upload.is_valid(raise_exception=True)
                    file = upload.validated_data["file"]
                    serializer = DocumentSerializer(
                        data={
                            "file": file,
                            "title": "Letterhead",
                            "category": CATEGORY,
                            "description": getattr(current(), "description", ""),
                        },
                        context=context,
                    )
                    serializer.is_valid(raise_exception=True)
                    page_image(file.name, file.read())
                    file.seek(0)
                old = current()
                while old:
                    before = DocumentSerializer(old, context=context).data
                    old.archived_at = now()
                    old.save()
                    after = DocumentSerializer(old, context=context).data
                    self.log(old, "archive", before=before, after=after)
                    old = current()
                if request.method == "POST":
                    saved = serializer.save()
                    self.log(saved, "create", after=serializer.data)
        except Exception:
            # The transaction rolls back database writes only.
            if saved:
                saved.file.delete(save=False)
            raise
        if not saved:
            return Response(status=204)
        return Response({"letterhead": serializer.data}, status=201)
