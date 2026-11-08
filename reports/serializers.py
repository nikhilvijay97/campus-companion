from rest_framework import serializers

from .models import Report


class ReportSerializer(serializers.ModelSerializer):
    target_type = serializers.SerializerMethodField()
    target_name = serializers.SerializerMethodField()
    target_url = serializers.SerializerMethodField()
    reporter_name = serializers.CharField(source="reporter.full_name", read_only=True)

    class Meta:
        model = Report
        fields = [
            "id", "reporter", "reporter_name", "product", "resource", "reported_user",
            "target_type", "target_name", "target_url",
            "reason", "details", "status", "created_at", "resolved_at",
        ]
        read_only_fields = ["reporter", "status", "created_at", "resolved_at"]

    def get_target_type(self, obj):
        if obj.product_id:
            return "product"
        if obj.resource_id:
            return "resource"
        if obj.reported_user_id:
            return "user"
        return None

    def get_target_name(self, obj):
        if obj.product_id:
            return obj.product.product_name
        if obj.resource_id:
            return obj.resource.title
        if obj.reported_user_id:
            return obj.reported_user.full_name
        return None

    def get_target_url(self, obj):
        if obj.product_id:
            return f"/marketplace/{obj.product_id}/"
        if obj.resource_id:
            return "/community/"
        if obj.reported_user_id:
            return f"/chat/{obj.reported_user_id}/"
        return None

    def validate(self, attrs):
        product = attrs.get("product", getattr(self.instance, "product", None))
        resource = attrs.get("resource", getattr(self.instance, "resource", None))
        reported_user = attrs.get("reported_user", getattr(self.instance, "reported_user", None))
        if not any([product, resource, reported_user]):
            raise serializers.ValidationError(
                "Provide at least one target: product, resource, or reported_user."
            )
        if product is not None and product.is_deleted:
            raise serializers.ValidationError({"product": "This product no longer exists."})
        if resource is not None and resource.is_deleted:
            raise serializers.ValidationError({"resource": "This resource no longer exists."})
        return attrs

    def create(self, validated_data):
        validated_data["reporter"] = self.context["request"].user
        return super().create(validated_data)
