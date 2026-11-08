from django.contrib import admin
from .models import RentalItem, RentalItemImage, RentalRequest


class RentalItemImageInline(admin.TabularInline):
    model = RentalItemImage
    extra = 1


@admin.register(RentalItem)
class RentalItemAdmin(admin.ModelAdmin):
    list_display = ("item_name", "owner", "category", "rent_price", "deposit", "approval_status")
    list_filter = ("approval_status", "category")
    search_fields = ("item_name",)
    inlines = [RentalItemImageInline]


@admin.register(RentalRequest)
class RentalRequestAdmin(admin.ModelAdmin):
    list_display = ("rental_item", "requester", "rental_start", "rental_end", "status")
    list_filter = ("status",)
