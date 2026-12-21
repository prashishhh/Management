from django.conf import settings
from django.db import models


class EventQuerySet(models.QuerySet):
    def update(self, **kwargs):
        raise ValueError("Audit events cannot be updated.")

    def delete(self):
        raise ValueError("Audit events cannot be deleted.")

    def bulk_create(self, *args, **kwargs):
        raise ValueError("Create audit events individually to capture actor names.")


class Event(models.Model):
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    actor_name = models.CharField(max_length=150, blank=True, editable=False)
    action = models.CharField(max_length=24)
    resource = models.CharField(max_length=64)
    record_id = models.PositiveBigIntegerField(null=True)
    occurred_at = models.DateTimeField(auto_now_add=True, db_index=True)
    changes = models.JSONField(default=dict)
    reason = models.CharField(max_length=300, blank=True)
    objects = EventQuerySet.as_manager()

    class Meta:
        indexes = (
            models.Index(
                fields=("resource", "record_id", "-id"), name="audit_record_history"
            ),
        )

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValueError("Audit events cannot be updated.")
        self.actor_name = self.actor.username
        kwargs["force_insert"] = True
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValueError("Audit events cannot be deleted.")
