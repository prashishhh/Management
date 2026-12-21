from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from documents.serializers import DocumentSerializer
from expenses.serializers.receipts import ReceiptBatch


class ReceiptActions:
    @extend_schema(request=ReceiptBatch, responses={201: DocumentSerializer(many=True)})
    @action(detail=True, methods=["post"], parser_classes=(MultiPartParser,))
    def receipts(self, request, pk=None):
        batch = ReceiptBatch(data=request.data)
        batch.is_valid(raise_exception=True)
        saved = []
        try:
            with transaction.atomic():
                expense = self.get_object()
                pending = []
                for file in batch.validated_data["files"]:
                    metadata = {
                        "file": file,
                        "title": file.name[:180],
                        "category": "Receipt",
                        "expense": expense.pk,
                    }
                    serializer = DocumentSerializer(
                        data=metadata, context=self.get_serializer_context()
                    )
                    serializer.is_valid(raise_exception=True)
                    pending.append(serializer)
                for serializer in pending:
                    document = serializer.save()
                    saved.append(document)
                    self.log(document, "create", after=serializer.data)
        except Exception:
            # Database rollback does not undo filesystem writes.
            for document in saved:
                document.file.delete(save=False)
            raise
        return Response(DocumentSerializer(saved, many=True).data, status=201)
