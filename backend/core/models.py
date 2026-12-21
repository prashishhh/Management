from django.db import models


class RecordQuerySet(models.QuerySet):
    def delete(self):
        raise ValueError("Archive records through the API instead.")


class Record(models.Model):
    objects = RecordQuerySet.as_manager()

    def delete(self, *args, **kwargs):
        raise ValueError("Archive records through the API instead.")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    archived_at = models.DateTimeField(null=True, editable=False)

    class Meta:
        abstract = True
