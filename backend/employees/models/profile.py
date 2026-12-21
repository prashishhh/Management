from django.db import models

from core.models import Record


class Department(models.Model):
    name = models.CharField(max_length=120, primary_key=True)

    def __str__(self):
        return self.name


class Position(models.Model):
    name = models.CharField(max_length=120, primary_key=True)

    def __str__(self):
        return self.name


class Employee(Record):
    full_name = models.CharField(max_length=160)
    department = models.ForeignKey(Department, on_delete=models.PROTECT)
    designation = models.ForeignKey(Position, on_delete=models.PROTECT)
    phone = models.CharField(max_length=32, blank=True)
    email = models.EmailField(blank=True)
    address = models.TextField(blank=True)
    permanent_address = models.TextField(blank=True)
    identification_type = models.CharField(max_length=60, blank=True)
    identification_number = models.CharField(max_length=100, blank=True)
    photo = models.ForeignKey(
        "documents.Document",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    joined_on = models.DateField()
    left_on = models.DateField(null=True, blank=True)
    active = models.BooleanField(default=True)

    class Meta:
        constraints = (
            models.CheckConstraint(
                condition=models.Q(left_on=None)
                | models.Q(active=False, left_on__gte=models.F("joined_on")),
                name="employee_valid_departure",
            ),
            models.UniqueConstraint(
                fields=["identification_type", "identification_number"],
                condition=~models.Q(identification_number=""),
                name="employee_unique_identification",
            ),
        )

    @property
    def employee_code(self) -> str:
        return f"EMP-{self.pk:05d}"
