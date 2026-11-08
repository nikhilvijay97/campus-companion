from rest_framework import serializers

from core.validators import validate_image_file
from .models import Message


class MessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source="sender.full_name", read_only=True)
    receiver_name = serializers.CharField(source="receiver.full_name", read_only=True)

    class Meta:
        model = Message
        fields = [
            "id", "sender", "sender_name", "receiver", "receiver_name",
            "message", "image", "timestamp", "is_read",
        ]
        read_only_fields = ["sender", "timestamp", "is_read"]

    def validate_image(self, value):
        if value:
            validate_image_file(value)
        return value

    def validate(self, attrs):
        message = (attrs.get("message") or "").strip()
        image = attrs.get("image")
        if not message and not image:
            raise serializers.ValidationError("A message must contain text or an image.")
        attrs["message"] = message
        return attrs

    def create(self, validated_data):
        validated_data["sender"] = self.context["request"].user
        return super().create(validated_data)
