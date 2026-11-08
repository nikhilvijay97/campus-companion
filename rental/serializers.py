from django.conf import settings
from rest_framework import serializers

from core.validators import validate_image_file
from .models import RentalItem, RentalItemImage, RentalRequest

MATERIAL_RENTAL_FIELDS = ("item_name", "description", "rent_price", "deposit", "category")


class RentalItemImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = RentalItemImage
        fields = ["id", "image", "order"]


class RentalItemSerializer(serializers.ModelSerializer):
    images = RentalItemImageSerializer(many=True, read_only=True)
    uploaded_images = serializers.ListField(
        child=serializers.ImageField(), write_only=True, required=False
    )
    owner_name = serializers.CharField(source="owner.full_name", read_only=True)

    class Meta:
        model = RentalItem
        fields = [
            "id", "owner", "owner_name", "category", "item_name", "description",
            "rent_price", "deposit", "available_from", "available_until",
            "images", "uploaded_images", "approval_status", "created_at",
        ]
        read_only_fields = ["owner", "approval_status", "created_at"]

    def validate_rent_price(self, value):
        if value <= 0:
            raise serializers.ValidationError("Rent price must be greater than 0.")
        return value

    def validate_deposit(self, value):
        if value < 0:
            raise serializers.ValidationError("Deposit cannot be negative.")
        return value

    def validate_uploaded_images(self, files):
        if len(files) > settings.MAX_PRODUCT_IMAGES:
            raise serializers.ValidationError(
                f"Maximum {settings.MAX_PRODUCT_IMAGES} images allowed."
            )
        for f in files:
            validate_image_file(f)
        existing = self.instance.images.count() if self.instance else 0
        if existing + len(files) > settings.MAX_PRODUCT_IMAGES:
            raise serializers.ValidationError(
                f"A rental listing may have at most {settings.MAX_PRODUCT_IMAGES} images in total."
            )
        return files

    def validate(self, attrs):
        start = attrs.get("available_from", getattr(self.instance, "available_from", None))
        end = attrs.get("available_until", getattr(self.instance, "available_until", None))
        if start and end and end <= start:
            raise serializers.ValidationError("available_until must be after available_from.")
        return attrs

    def create(self, validated_data):
        images = validated_data.pop("uploaded_images", [])
        validated_data["owner"] = self.context["request"].user
        item = super().create(validated_data)
        for i, img in enumerate(images):
            RentalItemImage.objects.create(rental_item=item, image=img, order=i)
        return item

    def update(self, instance, validated_data):
        images = validated_data.pop("uploaded_images", [])
        was_approved = instance.approval_status == RentalItem.ApprovalStatus.APPROVED
        material_changed = any(
            field in validated_data and validated_data[field] != getattr(instance, field)
            for field in MATERIAL_RENTAL_FIELDS
        )
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if was_approved and (material_changed or images):
            instance.approval_status = RentalItem.ApprovalStatus.PENDING
        instance.save()
        start = instance.images.count()
        for i, img in enumerate(images):
            RentalItemImage.objects.create(rental_item=instance, image=img, order=start + i)
        if was_approved and (material_changed or images):
            from notifications.models import Notification
            Notification.objects.create(
                user=instance.owner,
                title="Rental Listing Sent for Re-approval",
                message=(
                    f'Your approved rental listing "{instance.item_name}" was edited and is '
                    "pending admin approval again."
                ),
                notification_type=Notification.NotificationType.INFO,
            )
        return instance


class RentalRequestSerializer(serializers.ModelSerializer):
    requester_name = serializers.CharField(source="requester.full_name", read_only=True)
    item_name = serializers.CharField(source="rental_item.item_name", read_only=True)

    class Meta:
        model = RentalRequest
        fields = [
            "id", "rental_item", "item_name", "requester", "requester_name", "request_date",
            "rental_start", "rental_end", "status",
        ]
        read_only_fields = ["requester", "request_date", "status"]

    def validate(self, attrs):
        # PATCH-safe: fall back to the existing instance for omitted fields.
        item = attrs.get("rental_item", getattr(self.instance, "rental_item", None))
        start = attrs.get("rental_start", getattr(self.instance, "rental_start", None))
        end = attrs.get("rental_end", getattr(self.instance, "rental_end", None))
        request = self.context.get("request")

        if not item or not start or not end:
            raise serializers.ValidationError("rental_item, rental_start and rental_end are required.")
        if end <= start:
            raise serializers.ValidationError("rental_end must be after rental_start.")
        if item.is_deleted or not item.is_active:
            raise serializers.ValidationError({"rental_item": "This rental item is no longer available."})
        if item.approval_status != RentalItem.ApprovalStatus.APPROVED:
            raise serializers.ValidationError({"rental_item": "This rental item is not approved yet."})
        if request and item.owner_id == request.user.id:
            raise serializers.ValidationError({"rental_item": "You cannot request your own rental item."})
        if start < item.available_from or end > item.available_until:
            raise serializers.ValidationError(
                {"rental_start": "Requested dates must fall within the item's availability window "
                                 f"({item.available_from} to {item.available_until})."}
            )

        overlapping = RentalRequest.objects.filter(
            rental_item=item,
            status=RentalRequest.Status.ACCEPTED,
            rental_start__lt=end,
            rental_end__gt=start,
        ).exclude(pk=getattr(self.instance, "pk", None))
        if overlapping.exists():
            raise serializers.ValidationError("This item is already booked for overlapping dates.")
        return attrs

    def create(self, validated_data):
        validated_data["requester"] = self.context["request"].user
        return super().create(validated_data)
