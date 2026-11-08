from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import viewsets, permissions

from .models import Report
from .serializers import ReportSerializer


class ReportViewSet(viewsets.ModelViewSet):
    """POST /api/reports — students report a product, resource or user."""
    serializer_class = ReportSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "post", "head"]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["status", "product", "resource", "reported_user"]

    def get_queryset(self):
        qs = Report.objects.select_related(
            "product", "resource", "reported_user", "reporter"
        )
        if self.request.user.is_staff:
            return qs
        return qs.filter(reporter=self.request.user)
