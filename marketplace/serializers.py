from django.conf import settings
from rest_framework import serializers

from core.validators import validate_image_file
from .models import Category, Product, ProductImage

MATERIAL_PRODUCT_FIELDS = ("product_name", "description", "category", "condition")


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "category_name"]


class ProductImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductImage
        fields = ["id", "image", "order"]


class ProductSerializer(serializers.ModelSerializer):
    images = ProductImageSerializer(many=True, read_only=True)
    uploaded_images = serializers.ListField(
        child=serializers.ImageField(), write_only=True, required=False
    )
    remove_image_ids = serializers.ListField(
        child=serializers.IntegerField(), write_only=True, required=False
    )
    seller_name = serializers.CharField(source="seller.full_name", read_only=True)
    category_name = serializers.CharField(source="category.category_name", read_only=True)

    class Meta:
        model = Product
        fields = [
            "id", "seller", "seller_name", "category", "category_name", "product_name",
            "description", "price", "condition", "availability", "approval_status",
            "sold", "images", "uploaded_images", "remove_image_ids", "views_count",
            "created_at",
        ]
        read_only_fields = [
            "seller", "approval_status", "sold", "views_count", "created_at",
        ]

    def validate_price(self, value):
        if value <= 0:
            raise serializers.ValidationError("Price cannot be negative or zero.")
        return value

    def _existing_image_count(self):
        if self.instance is None:
            return 0
        if hasattr(self.initial_data, "getlist"):
            remove_ids = self.initial_data.getlist("remove_image_ids")
        else:
            remove_ids = self.initial_data.get("remove_image_ids") or []
        existing = self.instance.images.exclude(pk__in=remove_ids).count()
        return existing

    def validate_uploaded_images(self, files):
        if len(files) > settings.MAX_PRODUCT_IMAGES:
            raise serializers.ValidationError(f"Maximum {settings.MAX_PRODUCT_IMAGES} images allowed.")
        for f in files:
            validate_image_file(f)
        if self._existing_image_count() + len(files) > settings.MAX_PRODUCT_IMAGES:
            raise serializers.ValidationError(
                f"A product may have at most {settings.MAX_PRODUCT_IMAGES} images in total."
            )
        return files

    def validate_remove_image_ids(self, ids):
        if self.instance is None:
            return ids
        valid = set(self.instance.images.filter(pk__in=ids).values_list("pk", flat=True))
        return [i for i in ids if i in valid]

    def create(self, validated_data):
        images = validated_data.pop("uploaded_images", [])
        validated_data.pop("remove_image_ids", None)
        validated_data["seller"] = self.context["request"].user
        product = Product.objects.create(**validated_data)
        for i, img in enumerate(images):
            ProductImage.objects.create(product=product, image=img, order=i)
        return product

    def update(self, instance, validated_data):
        images = validated_data.pop("uploaded_images", [])
        remove_ids = validated_data.pop("remove_image_ids", [])

        # Snapshot approval-relevant values before applying the change.
        was_approved = instance.approval_status == Product.ApprovalStatus.APPROVED
        material_changed = any(
            field in validated_data and validated_data[field] != getattr(instance, field)
            for field in MATERIAL_PRODUCT_FIELDS
        )
        images_changed = bool(images or remove_ids)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        # A price-only edit to an approved product keeps its approval status
        # (the wishlist price-drop signal still fires on save).
        if was_approved and (material_changed or images_changed):
            instance.approval_status = Product.ApprovalStatus.PENDING

        instance.save()

        if remove_ids:
            instance.images.filter(pk__in=remove_ids).delete()
        start = instance.images.count()
        for i, img in enumerate(images):
            ProductImage.objects.create(product=instance, image=img, order=start + i)

        if was_approved and (material_changed or images_changed):
            from notifications.models import Notification
            Notification.objects.create(
                user=instance.seller,
                title="Listing Sent for Re-approval",
                message=(
                    f'Your approved listing "{instance.product_name}" was edited and is '
                    "pending admin approval again."
                ),
                notification_type=Notification.NotificationType.INFO,
            )
        return instance
