from django.contrib import admin

from .models import PasswordResetRequest


@admin.register(PasswordResetRequest)
class PasswordResetRequestAdmin(admin.ModelAdmin):
    list_display = ("admission_number", "college_email", "status", "created_at", "handled_by")
    list_filter = ("status",)
    search_fields = ("admission_number", "college_email")
