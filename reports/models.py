from django.conf import settings
from django.db import models

from marketplace.models import Product
from community.models import SharedResource


class Report(models.Model):
    class Reason(models.TextChoices):
        FAKE_PRODUCT = "FAKE_PRODUCT", "Fake Product"
        SPAM = "SPAM", "Spam"
        WRONG_CATEGORY = "WRONG_CATEGORY", "Wrong Category"
        INAPPROPRIATE_NOTES = "INAPPROPRIATE_NOTES", "Inappropriate Notes"
        DUPLICATE_CONTENT = "DUPLICATE_CONTENT", "Duplicate Content"

    class Status(models.TextChoices):
        OPEN = "OPEN", "Open"
        DISMISSED = "DISMISSED", "Dismissed"
        DELETED = "DELETED", "Content Deleted"
        USER_SUSPENDED = "USER_SUSPENDED", "User Suspended"

    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reports_filed")
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="reports", null=True, blank=True)
    resource = models.ForeignKey(
        SharedResource, on_delete=models.CASCADE, related_name="reports", null=True, blank=True
    )
    reported_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, related_name="reports_against",
        null=True, blank=True,
    )
    reason = models.CharField(max_length=30, choices=Reason.choices)
    details = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Report #{self.pk} on {self.target_label} ({self.status})"

    @property
    def target_label(self):
        if self.product_id:
            return f"Product: {self.product.product_name}"
        if self.resource_id:
            return f"Resource: {self.resource.title}"
        if self.reported_user_id:
            return f"User: {self.reported_user.full_name}"
        return "No target"

    @property
    def owner(self):
        """Owner of whichever target this report points at."""
        if self.product_id:
            return self.product.seller
        if self.resource_id:
            return self.resource.uploader
        return self.reported_user
