from io import BytesIO

from django.http import FileResponse, HttpResponse
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser, MultiPartParser

from accounts.permissions import OwnerOnly
from core.register import RegisterViewSet

from .access import visible_documents
from .models import Document
from .serializers import DocumentSerializer
from .services import MAX_BYTES, decode, verified_bytes


class FileCheck(serializers.Serializer):
    file = serializers.FileField()


@extend_schema_view(
    list=extend_schema(
        parameters=[
            OpenApiParameter(key)
            for key in (
                "employee",
                "expense",
                "letter",
                "income",
                "category",
                "archived",
                "from",
                "to",
            )
        ]
    )
)
class DocumentViewSet(RegisterViewSet):
    queryset = Document.objects.all()
    serializer_class = DocumentSerializer
    parser_classes = (MultiPartParser, JSONParser)
    http_method_names = ("get", "post", "patch", "delete", "options")
    filter_fields = ("employee", "expense", "letter", "income", "category")
    date_field = "created_at__date"
    search_fields = ("title", "filename", "category", "description")

    def get_permissions(self):
        if self.action == "partial_update":
            return [OwnerOnly()]
        return super().get_permissions()

    def get_queryset(self):
        return visible_documents(super().get_queryset(), self.request.user)

    def create(self, request, *args, **kwargs):
        self.uploaded = None
        try:
            return super().create(request, *args, **kwargs)
        except Exception:
            # The transaction rolls back database writes only.
            if self.uploaded:
                self.uploaded.file.delete(save=False)
            raise

    def perform_create(self, serializer):
        self.uploaded = serializer.save()
        self.log(self.uploaded, "create", after=serializer.data)

    @extend_schema(
        request={"multipart/form-data": FileCheck},
        responses={(200, "image/png"): bytes},
    )
    @action(
        detail=False,
        methods=["post"],
        parser_classes=(MultiPartParser,),
        pagination_class=None,
    )
    def check(self, request):
        """Preview a chosen file's first page. Nothing is stored or logged."""
        upload = FileCheck(data=request.data)
        upload.is_valid(raise_exception=True)
        file = upload.validated_data["file"]
        if file.size > MAX_BYTES:
            raise serializers.ValidationError({"file": "File exceeds 10 MiB."})
        return HttpResponse(decode(file.name, file.read(), 1), content_type="image/png")

    @extend_schema(responses=bytes)
    @action(detail=True)
    def download(self, request, pk=None):
        document = self.get_object()
        data = verified_bytes(document)
        self.log(document, "download")
        return FileResponse(
            BytesIO(data),
            as_attachment=True,
            filename=document.filename,
            content_type="application/octet-stream",
        )

    @extend_schema(
        parameters=[OpenApiParameter("page", int)],
        responses={(200, "image/png"): bytes},
    )
    @action(detail=True)
    def preview(self, request, pk=None):
        document = self.get_object()
        page = serializers.IntegerField(min_value=1, max_value=100000).run_validation(
            request.query_params.get("page", 1)
        )
        image = decode(document.filename, verified_bytes(document), page)
        self.log(document, "preview", page=page)
        return HttpResponse(image, content_type="image/png")
