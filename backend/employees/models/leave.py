from django.db import models

from core.models import Record


class Leave(Record):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    employee = models.ForeignKey(
        "employees.Employee", related_name="leaves", on_delete=models.PROTECT
    )
    category = models.CharField(max_length=80)
    start_on = models.DateField()
    end_on = models.DateField()
    reason = models.TextField(blank=True)
    status = models.CharField(max_length=12, choices=Status, default=Status.PENDING)

    class Meta:
        constraints = (
            models.CheckConstraint(
                condition=models.Q(end_on__gte=models.F("start_on")),
                name="leave_dates_ordered",
            ),
        )

    @property
    def days(self) -> int:
        return (self.end_on - self.start_on).days + 1
