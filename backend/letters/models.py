from django.db import models

from core.models import Record


class ReferenceSequence(models.Model):
    prefix = models.CharField(max_length=40, unique=True)
    last = models.PositiveIntegerField(default=0)


class Letter(Record):
    reference = models.CharField(max_length=100, unique=True)
    reference_key = models.CharField(
        max_length=400, db_index=True, editable=False, default=""
    )
    sender_reference = models.CharField(max_length=160, blank=True)
    direction = models.CharField(
        max_length=8, choices=[("IN", "Incoming"), ("OUT", "Outgoing")]
    )
    date = models.DateField()
    party = models.CharField(max_length=180)
    subject = models.CharField(max_length=240)
    # The printed text of an outgoing letter. Remarks stay internal.
    body = models.TextField(blank=True)
    remarks = models.TextField(blank=True)
    status = models.CharField(max_length=40)
