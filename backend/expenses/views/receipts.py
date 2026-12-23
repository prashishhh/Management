from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from documents.serializers import DocumentSerializer
from expenses.serializers.receipts import ReceiptBatch


def attach_files(view, request, parent, category):
    """Store every file in the request on one record, or none of them."""
    batch = ReceiptBatch(data=request.data)
    batch.is_valid(raise_exception=True)
    saved = []
    try:
        with transaction.atomic():
            record = view.get_object()
            pending = []
            for file in batch.validated_data["files"]:
                metadata = {
                    "file": file,
                    "title": file.name[:180],
                    "category": category,
                    parent: record.pk,
                }
                serializer = DocumentSerializer(
                    data=metadata, context=view.get_serializer_context()
                )
                serializer.is_valid(raise_exception=True)
                pending.append(serializer)
            for serializer in pending:
                document = serializer.save()
                saved.append(document)
                view.log(document, "create", after=serializer.data)
    except Exception:
        # Database rollback does not undo filesystem writes.
        for document in saved:
            document.file.delete(save=False)
        raise
    return Response(DocumentSerializer(saved, many=True).data, status=201)


class ReceiptActions:
    @extend_schema(request=ReceiptBatch, responses={201: DocumentSerializer(many=True)})
    @action(detail=True, methods=["post"], parser_classes=(MultiPartParser,))
    def receipts(self, request, pk=None):
        return attach_files(self, request, "expense", "Receipt")
