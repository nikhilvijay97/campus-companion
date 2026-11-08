from django.db.models import Q
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import viewsets, permissions, filters, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import IsApprovedStudent, IsOwnerOrStaff
from .models import SharedResource, normalize_exam_type
from .serializers import SharedResourceSerializer

PROTECTED_FIELDS = {"approval_status", "uploader", "reward_points_awarded", "download_count"}


class SharedResourceViewSet(viewsets.ModelViewSet):
    """GET /api/resources, POST /api/upload-resource (aliased below)."""
    serializer_class = SharedResourceSerializer
    permission_classes = [permissions.IsAuthenticated, IsApprovedStudent, IsOwnerOrStaff]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = [
        "department", "semester", "subject", "resource_type",
        "exam_year", "approval_status",
    ]
    search_fields = ["title", "description"]

    def get_queryset(self):
        qs = SharedResource.objects.select_related(
            "uploader", "department", "semester", "subject"
        ).filter(is_deleted=False)
        user = self.request.user
        if user.is_staff:
            return qs
        return qs.filter(Q(approval_status=SharedResource.ApprovalStatus.APPROVED) | Q(uploader=user))

    def perform_create(self, serializer):
        instance = serializer.save()
        # Pre-flight duplicate check at upload time (the authoritative check runs
        # again at admin-approval time via rewards.services).
        if instance.is_duplicate_question_paper():
            instance.approval_status = SharedResource.ApprovalStatus.REJECTED
            instance.save(update_fields=["approval_status"])

    def update(self, request, *args, **kwargs):
        instance = self.get_object()
        if not (request.user.is_staff or instance.uploader_id == request.user.id):
            return Response({"detail": "Only the uploader can edit this resource."},
                            status=status.HTTP_403_FORBIDDEN)
        forbidden = PROTECTED_FIELDS.intersection(request.data.keys())
        if forbidden:
            return Response(
                {"detail": f"These fields cannot be edited: {', '.join(sorted(forbidden))}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        instance = serializer.instance
        old_title, old_file = instance.title, instance.file_path.name
        was_approved = instance.approval_status == SharedResource.ApprovalStatus.APPROVED
        updated = serializer.save()
        changed_sensitive = updated.title != old_title or updated.file_path.name != old_file
        if was_approved and changed_sensitive:
            # Keep awarded points, but require the edited file/title to be
            # reviewed again before it becomes visible.
            updated.approval_status = SharedResource.ApprovalStatus.PENDING
            updated.save(update_fields=["approval_status"])
            from notifications.models import Notification
            Notification.objects.create(
                user=updated.uploader,
                title="Resource Sent for Re-approval",
                message=(
                    f'Your approved resource "{updated.title}" was edited and is pending '
                    "admin review again. Points already awarded were kept."
                ),
                notification_type=Notification.NotificationType.INFO,
            )

    def perform_destroy(self, instance):
        instance.soft_delete()

    @action(detail=True, methods=["post"])
    def download(self, request, pk=None):
        resource = self.get_object()
        resource.download_count += 1
        resource.save(update_fields=["download_count"])
        return Response({"file_path": resource.file_path.url if resource.file_path else None})


class DuplicateCheckView(APIView):
    """
    POST /api/resources/duplicate-check
    Body: department, semester, subject, exam_type, exam_year
    Question Papers only. Returns 409 Conflict if a match already exists.
    """
    permission_classes = [permissions.IsAuthenticated, IsApprovedStudent]

    def post(self, request):
        required = ["department", "semester", "subject", "exam_type", "exam_year"]
        missing = [f for f in required if not request.data.get(f)]
        if missing:
            return Response({"detail": f"Missing fields: {', '.join(missing)}"}, status=400)

        exam_type = normalize_exam_type(request.data["exam_type"])
        exists = SharedResource.objects.filter(
            resource_type=SharedResource.ResourceType.QUESTION_PAPER,
            department_id=request.data["department"],
            semester_id=request.data["semester"],
            subject_id=request.data["subject"],
            exam_type__iexact=exam_type,
            exam_year=request.data["exam_year"],
            approval_status=SharedResource.ApprovalStatus.APPROVED,
        ).exists()

        if exists:
            return Response(
                {"detail": "Question paper already exists.",
                 "message": "This question paper is already available."},
                status=status.HTTP_409_CONFLICT,
            )
        return Response({"detail": "No duplicate found."}, status=200)
