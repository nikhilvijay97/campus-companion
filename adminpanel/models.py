from django.conf import settings
from django.db import models

from core.models import TimeStampedModel


class PasswordResetRequest(TimeStampedModel):
    """A student's forgotten-password request, triaged by an admin."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        HANDLED = "HANDLED", "Handled"

    admission_number = models.CharField(max_length=30, db_index=True)
    college_email = models.EmailField(db_index=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    handled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="handled_password_resets",
    )

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.admission_number} ({self.status})"
