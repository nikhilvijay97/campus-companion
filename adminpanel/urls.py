from django.urls import path

from .views import (
    DashboardView, ApproveStudentView, RestoreUserView, ApproveProductView,
    ApproveRentalView, ApproveResourceView, AdminStudentListView,
    AdminRedemptionListView, ApproveRedemptionView, ResolveReportView,
    ForgotPasswordView, AdminPasswordResetListView, AdminPasswordResetActionView,
)

urlpatterns = [
    path("admin/dashboard", DashboardView.as_view(), name="admin-dashboard"),
    path("admin/students", AdminStudentListView.as_view(), name="admin-student-list"),
    path("admin/redemptions", AdminRedemptionListView.as_view(), name="admin-redemption-list"),
    path("admin/password-resets", AdminPasswordResetListView.as_view(), name="admin-password-resets"),
    path("admin/password-resets/<int:pk>", AdminPasswordResetActionView.as_view(), name="admin-password-reset-action"),
    path("admin/restore-user", RestoreUserView.as_view(), name="admin-restore-user"),
    path("approve-student", ApproveStudentView.as_view(), name="approve-student"),
    path("approve-product", ApproveProductView.as_view(), name="approve-product"),
    path("approve-rental", ApproveRentalView.as_view(), name="approve-rental"),
    path("approve-resource", ApproveResourceView.as_view(), name="approve-resource"),
    path("approve-redemption", ApproveRedemptionView.as_view(), name="approve-redemption"),
    path("resolve-report", ResolveReportView.as_view(), name="resolve-report"),
    path("forgot-password", ForgotPasswordView.as_view(), name="forgot-password"),
]
