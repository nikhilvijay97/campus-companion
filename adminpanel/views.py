import secrets
import string

from django.db import transaction
from django.db.models import Count, F
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.serializers import UserProfileSerializer
from core.models import AuditLog
from community.models import SharedResource
from marketplace.models import Product
from rental.models import RentalItem
from reports.models import Report
from rewards.models import RewardHistory, RewardRedemption
from rewards.serializers import RewardRedemptionSerializer
from rewards.services import (
    AlreadyApprovedError, DuplicateQuestionPaperError, approve_shared_resource,
    refund_redemption, reject_shared_resource,
)
from .models import PasswordResetRequest


class IsStaffOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)


class AdminPagination(PageNumberPagination):
    page_size = 12
    page_size_query_param = "page_size"
    max_page_size = 100


def _paginated_response(view, request, queryset, serializer_class):
    paginator = AdminPagination()
    page = paginator.paginate_queryset(queryset, request, view=view)
    data = serializer_class(page, many=True, context={"request": request}).data
    return paginator.get_paginated_response(data)


class DashboardView(APIView):
    """GET /api/admin/dashboard — cards + basic chart data."""
    permission_classes = [IsStaffOnly]

    def get(self, request):
        data = {
            "cards": {
                "total_students": User.objects.filter(is_deleted=False).count(),
                "approved_students": User.objects.filter(status=User.Status.APPROVED).count(),
                "pending_students": User.objects.filter(status=User.Status.PENDING).count(),
                "marketplace_products": Product.objects.filter(is_deleted=False).count(),
                "pending_products": Product.objects.filter(approval_status=Product.ApprovalStatus.PENDING).count(),
                "rental_items": RentalItem.objects.filter(is_deleted=False).count(),
                "pending_rentals": RentalItem.objects.filter(
                    approval_status=RentalItem.ApprovalStatus.PENDING
                ).count(),
                "resources": SharedResource.objects.filter(is_deleted=False).count(),
                "pending_resources": SharedResource.objects.filter(
                    approval_status=SharedResource.ApprovalStatus.PENDING
                ).count(),
                "reward_requests": RewardRedemption.objects.filter(status=RewardRedemption.Status.PENDING).count(),
                "reports": Report.objects.filter(status=Report.Status.OPEN).count(),
                "password_resets": PasswordResetRequest.objects.filter(
                    status=PasswordResetRequest.Status.PENDING
                ).count(),
            },
            "charts": {
                "popular_categories": list(
                    Product.objects.filter(approval_status=Product.ApprovalStatus.APPROVED)
                    .values("category__category_name").annotate(total=Count("id")).order_by("-total")[:10]
                ),
                "most_active_students": list(
                    User.objects.filter(status=User.Status.APPROVED)
                    .order_by("-reward_points").values("full_name", "reward_points")[:10]
                ),
            },
            "latest_activities": list(
                AuditLog.objects.order_by("-created_at").values("action", "description", "created_at")[:20]
            ),
        }
        return Response(data)


class ApproveStudentView(APIView):
    permission_classes = [IsStaffOnly]

    def post(self, request):
        user = User.objects.filter(pk=request.data.get("user_id")).first()
        if not user:
            return Response({"detail": "Student not found."}, status=status.HTTP_404_NOT_FOUND)
        action = request.data.get("action", "approve")
        if action == "approve":
            user.status = User.Status.APPROVED
            user.is_active = True
            user.save(update_fields=["status", "is_active"])
            from notifications.models import Notification
            Notification.objects.create(
                user=user, title="Registration Approved",
                message="Your account has been verified. You can now log in.",
                notification_type=Notification.NotificationType.SUCCESS,
            )
            AuditLog.objects.create(actor=request.user, action="STUDENT_VERIFICATION",
                                     description=f"Approved {user.admission_number}")
        else:
            user.status = User.Status.REJECTED
            user.rejection_reason = request.data.get("reason", "")
            user.save(update_fields=["status", "rejection_reason"])
            AuditLog.objects.create(actor=request.user, action="STUDENT_VERIFICATION",
                                     description=f"Rejected {user.admission_number}")
        return Response({"detail": f"Student {action}d."})


class RestoreUserView(APIView):
    """POST /api/admin/restore-user — reactivate a suspended student."""
    permission_classes = [IsStaffOnly]

    def post(self, request):
        user = User.objects.filter(pk=request.data.get("user_id"), is_deleted=False).first()
        if not user:
            return Response({"detail": "Student not found."}, status=status.HTTP_404_NOT_FOUND)
        if user.is_staff:
            return Response({"detail": "Staff accounts cannot be modified here."},
                            status=status.HTTP_400_BAD_REQUEST)
        user.is_active = True
        user.save(update_fields=["is_active"])
        AuditLog.objects.create(actor=request.user, action="ACCOUNT_RESTORED",
                                 description=f"Restored account {user.admission_number}")
        return Response({"detail": "Student account restored."})


class ApproveProductView(APIView):
    permission_classes = [IsStaffOnly]

    def post(self, request):
        product = Product.objects.filter(pk=request.data.get("product_id")).first()
        if not product:
            return Response({"detail": "Product not found."}, status=status.HTTP_404_NOT_FOUND)
        action = request.data.get("action", "approve")
        product.approval_status = Product.ApprovalStatus.APPROVED if action == "approve" else Product.ApprovalStatus.REJECTED
        product.save(update_fields=["approval_status"])
        from notifications.models import Notification
        if action == "approve":
            Notification.objects.create(
                user=product.seller, title="Product Approved",
                message=f'"{product.product_name}" is now visible in the Marketplace.',
                notification_type=Notification.NotificationType.SUCCESS,
            )
        else:
            Notification.objects.create(
                user=product.seller, title="Product Rejected",
                message=f'"{product.product_name}" was rejected by an admin.',
                notification_type=Notification.NotificationType.WARNING,
            )
        AuditLog.objects.create(
            actor=request.user,
            action="PRODUCT_APPROVAL" if action == "approve" else "PRODUCT_REJECTION",
            description=f"{action} product {product.product_name} (id={product.pk})",
        )
        return Response({"detail": f"Product {action}d."})


class ApproveRentalView(APIView):
    """POST /api/approve-rental — { rental_id, action: approve|reject } (staff only)."""
    permission_classes = [IsStaffOnly]

    def post(self, request):
        rental = RentalItem.objects.filter(pk=request.data.get("rental_id")).first()
        if not rental:
            return Response({"detail": "Rental item not found."}, status=status.HTTP_404_NOT_FOUND)
        action = request.data.get("action", "approve")
        if action not in ("approve", "reject"):
            return Response({"detail": "Invalid action."}, status=status.HTTP_400_BAD_REQUEST)
        rental.approval_status = (
            RentalItem.ApprovalStatus.APPROVED if action == "approve"
            else RentalItem.ApprovalStatus.REJECTED
        )
        rental.save(update_fields=["approval_status"])
        from notifications.models import Notification
        Notification.objects.create(
            user=rental.owner,
            title="Rental Listing Approved" if action == "approve" else "Rental Listing Rejected",
            message=(
                f'"{rental.item_name}" is now visible in Rentals.'
                if action == "approve" else
                f'"{rental.item_name}" was rejected by an admin.'
            ),
            notification_type=(
                Notification.NotificationType.SUCCESS if action == "approve"
                else Notification.NotificationType.WARNING
            ),
        )
        AuditLog.objects.create(
            actor=request.user,
            action="RENTAL_APPROVAL" if action == "approve" else "RENTAL_REJECTION",
            description=f"{action} rental {rental.item_name} (id={rental.pk})",
        )
        return Response({"detail": f"Rental {action}d."})


class ApproveResourceView(APIView):
    permission_classes = [IsStaffOnly]

    def post(self, request):
        resource = SharedResource.objects.filter(pk=request.data.get("resource_id")).first()
        if not resource:
            return Response({"detail": "Resource not found."}, status=status.HTTP_404_NOT_FOUND)
        action = request.data.get("action", "approve")
        if action == "approve":
            try:
                points = approve_shared_resource(resource, admin_user=request.user)
            except AlreadyApprovedError as exc:
                return Response({"detail": str(exc), "already_approved": True},
                                status=status.HTTP_200_OK)
            except DuplicateQuestionPaperError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
            return Response({"detail": f"Resource approved. +{points} points awarded."})
        try:
            clawed_back = reject_shared_resource(resource, admin_user=request.user)
        except AlreadyApprovedError as exc:  # pragma: no cover - defensive
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        detail = "Resource rejected."
        if clawed_back:
            detail = f"Resource rejected. {clawed_back} previously awarded points were reversed."
        return Response({"detail": detail})


class AdminStudentListView(APIView):
    """GET /api/admin/students?status=PENDING|APPROVED|REJECTED&page=N"""
    permission_classes = [IsStaffOnly]

    def get(self, request):
        qs = User.objects.filter(is_deleted=False, is_staff=False).select_related(
            "department", "semester"
        ).order_by("-date_joined")
        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)
        return _paginated_response(self, request, qs, UserProfileSerializer)


class AdminRedemptionListView(APIView):
    """GET /api/admin/redemptions?status=PENDING|APPROVED|REJECTED"""
    permission_classes = [IsStaffOnly]

    def get(self, request):
        qs = RewardRedemption.objects.select_related("user").order_by("-date")
        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)
        data = []
        for r in qs:
            item = RewardRedemptionSerializer(r).data
            item["user_name"] = r.user.full_name
            data.append(item)
        return Response(data)


class ApproveRedemptionView(APIView):
    """POST /api/approve-redemption — { redemption_id, action: approve|reject }"""
    permission_classes = [IsStaffOnly]

    def post(self, request):
        action = request.data.get("action", "approve")
        if action not in ("approve", "reject"):
            return Response({"detail": "Invalid action."}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            # Lock the row so two quick clicks cannot double-process/refund.
            redemption = RewardRedemption.objects.select_for_update().select_related("user").filter(
                pk=request.data.get("redemption_id")
            ).first()
            if not redemption:
                return Response({"detail": "Redemption request not found."},
                                status=status.HTTP_404_NOT_FOUND)
            if redemption.status != RewardRedemption.Status.PENDING:
                return Response({"detail": "This request has already been processed."},
                                status=status.HTTP_400_BAD_REQUEST)

            from notifications.models import Notification
            if action == "approve":
                redemption.status = RewardRedemption.Status.APPROVED
                redemption.save(update_fields=["status"])
                Notification.objects.create(
                    user=redemption.user, title="Redemption Approved",
                    message=f'Your redemption for "{redemption.reward_type}" has been approved.',
                    notification_type=Notification.NotificationType.SUCCESS,
                )
                AuditLog.objects.create(actor=request.user, action="REDEMPTION_APPROVAL",
                                         description=f"Approved redemption #{redemption.pk} for {redemption.user}")
            else:
                refund_redemption(redemption)
                redemption.status = RewardRedemption.Status.REJECTED
                redemption.save(update_fields=["status"])
                Notification.objects.create(
                    user=redemption.user, title="Redemption Rejected",
                    message=(f'Your redemption for "{redemption.reward_type}" was rejected '
                             "and points were refunded."),
                    notification_type=Notification.NotificationType.WARNING,
                )
                AuditLog.objects.create(actor=request.user, action="REDEMPTION_REJECTION",
                                         description=f"Rejected redemption #{redemption.pk} for {redemption.user}")
        return Response({"detail": f"Redemption {action}d."})


class ResolveReportView(APIView):
    """POST /api/resolve-report — { report_id, action: dismiss|delete_content|suspend_user }"""
    permission_classes = [IsStaffOnly]

    def post(self, request):
        report = Report.objects.select_related(
            "product", "resource", "reported_user"
        ).filter(pk=request.data.get("report_id")).first()
        if not report:
            return Response({"detail": "Report not found."}, status=status.HTTP_404_NOT_FOUND)

        action = request.data.get("action", "dismiss")
        if action not in ("dismiss", "delete_content", "suspend_user"):
            return Response({"detail": "Invalid action."}, status=status.HTTP_400_BAD_REQUEST)

        target_owner = report.owner
        if action in ("delete_content", "suspend_user") and not target_owner:
            return Response(
                {"detail": "This report has no product/resource/user target to act on."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if action == "delete_content" and not (report.product_id or report.resource_id):
            return Response(
                {"detail": "Delete Content requires a product or resource target."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if action == "delete_content":
            if report.product_id:
                report.product.soft_delete()
            elif report.resource_id:
                report.resource.soft_delete()
            report.status = Report.Status.DELETED
        elif action == "suspend_user":
            if target_owner.is_staff:
                return Response({"detail": "Staff accounts cannot be suspended."},
                                status=status.HTTP_400_BAD_REQUEST)
            target_owner.is_active = False
            target_owner.save(update_fields=["is_active"])
            report.status = Report.Status.USER_SUSPENDED
            AuditLog.objects.create(
                actor=request.user, action="ACCOUNT_SUSPENDED",
                description=f"Suspended {target_owner.admission_number} via report #{report.pk}",
            )
        else:
            report.status = Report.Status.DISMISSED

        report.resolved_at = timezone.now()
        report.save(update_fields=["status", "resolved_at"])
        AuditLog.objects.create(actor=request.user, action="REPORT_RESOLUTION",
                                 description=f"Resolved report #{report.pk} ({action})")
        return Response({"detail": f"Report resolved ({action})."})


class ForgotPasswordView(APIView):
    """POST /api/forgot-password — always returns the same generic success."""
    permission_classes = [permissions.AllowAny]
    throttle_scope = "forgot"

    GENERIC = (
        "If these details match a registered account, your request has been "
        "submitted and our admin team will help you regain access."
    )

    def post(self, request):
        admission = (request.data.get("admission_number") or "").strip()
        email = (request.data.get("college_email") or "").strip()
        if admission and email:
            user = User.objects.filter(
                admission_number__iexact=admission, college_email__iexact=email
            ).first()
            if user:
                PasswordResetRequest.objects.create(
                    admission_number=user.admission_number,
                    college_email=user.college_email,
                )
        return Response({"detail": self.GENERIC})


class AdminPasswordResetListView(APIView):
    """GET /api/admin/password-resets?status=PENDING"""
    permission_classes = [IsStaffOnly]

    def get(self, request):
        qs = PasswordResetRequest.objects.order_by("-created_at")
        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)
        data = [
            {
                "id": r.pk,
                "admission_number": r.admission_number,
                "college_email": r.college_email,
                "status": r.status,
                "created_at": r.created_at,
                "handled_by": r.handled_by.full_name if r.handled_by else None,
            }
            for r in qs
        ]
        return Response({"count": len(data), "results": data})


def _generate_temp_password(length=12):
    alphabet = string.ascii_letters + string.digits + "!@#$%"
    return "".join(secrets.choice(alphabet) for _ in range(length))


class AdminPasswordResetActionView(APIView):
    """POST /api/admin/password-resets/<pk> — { action: handle|set_temp_password }"""
    permission_classes = [IsStaffOnly]

    def post(self, request, pk):
        pr = PasswordResetRequest.objects.filter(pk=pk).first()
        if not pr:
            return Response({"detail": "Request not found."}, status=status.HTTP_404_NOT_FOUND)
        action = request.data.get("action", "handle")

        payload = {"detail": "Marked as handled."}
        if action == "set_temp_password":
            user = User.objects.filter(
                admission_number__iexact=pr.admission_number,
                college_email__iexact=pr.college_email,
            ).first()
            if not user:
                return Response({"detail": "Matching account not found."},
                                status=status.HTTP_404_NOT_FOUND)
            temp_password = _generate_temp_password()
            user.set_password(temp_password)
            user.save(update_fields=["password"])
            payload = {
                "detail": "Temporary password generated. Share it securely; it is shown once.",
                "temporary_password": temp_password,
            }
            AuditLog.objects.create(
                actor=request.user, action="PASSWORD_RESET_TEMP",
                description=f"Temporary password issued for {user.admission_number}",
            )
        elif action != "handle":
            return Response({"detail": "Invalid action."}, status=status.HTTP_400_BAD_REQUEST)

        pr.status = PasswordResetRequest.Status.HANDLED
        pr.handled_by = request.user
        pr.save(update_fields=["status", "handled_by"])
        AuditLog.objects.create(
            actor=request.user, action="PASSWORD_RESET_HANDLED",
            description=f"Handled password reset request #{pr.pk} for {pr.admission_number}",
        )
        return Response(payload)
