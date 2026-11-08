from django.db import transaction
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import viewsets, permissions, filters, status
from rest_framework.decorators import action
from rest_framework.response import Response

from core.permissions import IsApprovedStudent, IsOwnerOrReadOnly
from notifications.models import Notification
from .models import RentalItem, RentalRequest
from .serializers import RentalItemSerializer, RentalRequestSerializer


class RentalItemViewSet(viewsets.ModelViewSet):
    """GET/POST /api/rentals, PUT/DELETE /api/rentals/{id}"""
    serializer_class = RentalItemSerializer
    permission_classes = [permissions.IsAuthenticated, IsApprovedStudent, IsOwnerOrReadOnly]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["category", "owner", "approval_status"]
    search_fields = ["item_name", "description"]

    def get_queryset(self):
        qs = RentalItem.objects.select_related("owner", "category").prefetch_related("images").filter(
            is_deleted=False
        )
        user = self.request.user
        if user.is_staff:
            return qs
        from django.db.models import Q
        return qs.filter(Q(approval_status=RentalItem.ApprovalStatus.APPROVED) | Q(owner=user))

    def perform_destroy(self, instance):
        instance.soft_delete()


class RentalRequestViewSet(viewsets.ReadOnlyModelViewSet):
    """GET/POST /api/rental-request, plus accept/reject/complete/cancel.

    Generic PUT/PATCH/DELETE are intentionally disabled; requests can only move
    through the explicit, permission-checked actions below.
    """
    serializer_class = RentalRequestSerializer
    permission_classes = [permissions.IsAuthenticated, IsApprovedStudent]

    def get_queryset(self):
        user = self.request.user
        from django.db.models import Q
        return RentalRequest.objects.filter(
            Q(requester=user) | Q(rental_item__owner=user)
        ).select_related("rental_item", "requester")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        req = serializer.save()
        Notification.objects.create(
            user=req.rental_item.owner,
            title="New Rental Request",
            message=f'{req.requester.full_name} requested "{req.rental_item.item_name}" '
                    f"from {req.rental_start} to {req.rental_end}.",
            notification_type=Notification.NotificationType.INFO,
        )
        return Response(self.get_serializer(req).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def accept(self, request, pk=None):
        with transaction.atomic():
            req = RentalRequest.objects.select_for_update().select_related(
                "rental_item", "requester"
            ).filter(pk=pk).first()
            if not req:
                return Response({"detail": "Request not found."}, status=status.HTTP_404_NOT_FOUND)
            if req.rental_item.owner != request.user and not request.user.is_staff:
                return Response({"detail": "Only the owner can accept."}, status=status.HTTP_403_FORBIDDEN)
            if req.status != RentalRequest.Status.PENDING:
                return Response(
                    {"detail": f"Only PENDING requests can be accepted (current: {req.status})."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            # Re-check overlap with accepted bookings inside the transaction.
            overlapping = RentalRequest.objects.filter(
                rental_item=req.rental_item,
                status=RentalRequest.Status.ACCEPTED,
                rental_start__lt=req.rental_end,
                rental_end__gt=req.rental_start,
            ).exclude(pk=req.pk)
            if overlapping.exists():
                return Response(
                    {"detail": "This item is already booked for overlapping dates."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            req.status = RentalRequest.Status.ACCEPTED
            req.save(update_fields=["status"])
        Notification.objects.create(
            user=req.requester, title="Rental Accepted",
            message=f"Your rental request for {req.rental_item.item_name} was accepted.",
            notification_type=Notification.NotificationType.SUCCESS,
        )
        return Response({"detail": "Rental request accepted."})

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        with transaction.atomic():
            req = RentalRequest.objects.select_for_update().select_related(
                "rental_item", "requester"
            ).filter(pk=pk).first()
            if not req:
                return Response({"detail": "Request not found."}, status=status.HTTP_404_NOT_FOUND)
            if req.rental_item.owner != request.user and not request.user.is_staff:
                return Response({"detail": "Only the owner can reject."}, status=status.HTTP_403_FORBIDDEN)
            if req.status != RentalRequest.Status.PENDING:
                return Response(
                    {"detail": f"Only PENDING requests can be rejected (current: {req.status})."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            req.status = RentalRequest.Status.REJECTED
            req.save(update_fields=["status"])
        Notification.objects.create(
            user=req.requester, title="Rental Rejected",
            message=f'Your rental request for "{req.rental_item.item_name}" was rejected by the owner.',
            notification_type=Notification.NotificationType.WARNING,
        )
        return Response({"detail": "Rental request rejected."})

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        with transaction.atomic():
            req = RentalRequest.objects.select_for_update().select_related(
                "rental_item", "requester"
            ).filter(pk=pk).first()
            if not req:
                return Response({"detail": "Request not found."}, status=status.HTTP_404_NOT_FOUND)
            if req.rental_item.owner != request.user and not request.user.is_staff:
                return Response({"detail": "Only the owner can complete."}, status=status.HTTP_403_FORBIDDEN)
            if req.status != RentalRequest.Status.ACCEPTED:
                return Response(
                    {"detail": f"Only ACCEPTED requests can be completed (current: {req.status})."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            req.status = RentalRequest.Status.COMPLETED
            req.save(update_fields=["status"])
        Notification.objects.create(
            user=req.requester, title="Rental Completed",
            message=f"Your rental of {req.rental_item.item_name} is complete.",
            notification_type=Notification.NotificationType.INFO,
        )
        return Response({"detail": "Rental marked completed."})

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        with transaction.atomic():
            req = RentalRequest.objects.select_for_update().filter(pk=pk).first()
            if not req:
                return Response({"detail": "Request not found."}, status=status.HTTP_404_NOT_FOUND)
            if req.requester != request.user:
                return Response({"detail": "Only the requester can cancel."},
                                status=status.HTTP_403_FORBIDDEN)
            if req.status != RentalRequest.Status.PENDING:
                return Response({"detail": "Only PENDING requests can be cancelled."},
                                status=status.HTTP_400_BAD_REQUEST)
            req.status = RentalRequest.Status.REJECTED
            req.save(update_fields=["status"])
        return Response({"detail": "Rental request cancelled."})
