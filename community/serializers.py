from rest_framework import serializers

from core.validators import validate_resource_file
from .models import EXAM_TYPES, SharedResource, normalize_exam_type


class SharedResourceSerializer(serializers.ModelSerializer):
    uploader_name = serializers.CharField(source="uploader.full_name", read_only=True)
    subject_name = serializers.CharField(source="subject.subject_name", read_only=True)

    class Meta:
        model = SharedResource
        fields = [
            "id", "uploader", "uploader_name", "department", "semester", "subject",
            "subject_name", "resource_type", "title", "description", "exam_type",
            "exam_year", "file_path", "download_count", "approval_status",
            "reward_points_awarded", "created_at",
        ]
        read_only_fields = [
            "uploader", "download_count", "approval_status",
            "reward_points_awarded", "created_at",
        ]

    def validate_file_path(self, value):
        validate_resource_file(value)
        return value

    def validate(self, attrs):
        resource_type = attrs.get("resource_type", getattr(self.instance, "resource_type", None))
        if resource_type == SharedResource.ResourceType.QUESTION_PAPER:
            exam_type = normalize_exam_type(attrs.get("exam_type", getattr(self.instance, "exam_type", "")))
            exam_year = attrs.get("exam_year", getattr(self.instance, "exam_year", None))
            if not exam_type or not exam_year:
                raise serializers.ValidationError(
                    "exam_type and exam_year are required for Question Papers."
                )
            # Only the fixed catalogue is accepted; store the canonical label.
            if exam_type not in EXAM_TYPES:
                raise serializers.ValidationError(
                    {"exam_type": f"Choose one of: {', '.join(EXAM_TYPES)}."}
                )
            attrs["exam_type"] = exam_type
        elif "exam_type" in attrs:
            attrs["exam_type"] = normalize_exam_type(attrs["exam_type"])
        return attrs

    def create(self, validated_data):
        validated_data["uploader"] = self.context["request"].user
        return super().create(validated_data)
