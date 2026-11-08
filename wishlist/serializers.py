from rest_framework import serializers

from marketplace.models import Product
from marketplace.serializers import ProductSerializer
from .models import Wishlist


class WishlistSerializer(serializers.ModelSerializer):
    product_detail = ProductSerializer(source="product", read_only=True)

    class Meta:
        model = Wishlist
        fields = ["id", "product", "product_detail", "created_at"]
        read_only_fields = ["created_at"]

    def validate_product(self, product):
        request = self.context.get("request")
        if product.is_deleted or not product.is_active:
            raise serializers.ValidationError("This product is no longer available.")
        if product.approval_status != Product.ApprovalStatus.APPROVED:
            raise serializers.ValidationError("This product is not available in the marketplace.")
        if request and product.seller_id == request.user.id:
            raise serializers.ValidationError("You cannot wishlist your own product.")
        return product

    def create(self, validated_data):
        validated_data["user"] = self.context["request"].user
        return super().create(validated_data)
