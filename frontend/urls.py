from django.urls import path

from . import views

app_name = "frontend"

urlpatterns = [
    path("", views.landing, name="landing"),
    path("login/", views.login_view, name="login"),
    path("register/", views.register_view, name="register"),
    path("forgot-password/", views.forgot_password_view, name="forgot_password"),
    path("logout/", views.logout_view, name="logout"),

    path("dashboard/", views.dashboard, name="dashboard"),
    path("profile/", views.profile, name="profile"),
    path("profile/edit/", views.profile_edit, name="profile_edit"),

    path("marketplace/", views.marketplace_list, name="marketplace_list"),
    path("marketplace/mine/", views.marketplace_my, name="marketplace_my"),
    path("marketplace/upload/", views.marketplace_upload, name="marketplace_upload"),
    path("marketplace/<int:pk>/", views.marketplace_detail, name="marketplace_detail"),
    path("marketplace/<int:pk>/edit/", views.marketplace_edit, name="marketplace_edit"),

    path("rentals/", views.rental_list, name="rental_list"),
    path("rentals/mine/", views.rental_my, name="rental_my"),
    path("rentals/upload/", views.rental_upload, name="rental_upload"),
    path("rentals/<int:pk>/", views.rental_detail, name="rental_detail"),
    path("rentals/<int:pk>/edit/", views.rental_edit, name="rental_edit"),

    path("community/", views.community_list, name="community_list"),
    path("community/upload/", views.community_upload, name="community_upload"),

    path("rewards/", views.rewards_view, name="rewards"),
    path("notifications/", views.notifications_view, name="notifications"),

    path("chat/", views.chat_inbox, name="chat_inbox"),
    path("chat/<int:user_id>/", views.chat_conversation, name="chat_conversation"),

    path("wishlist/", views.wishlist_view, name="wishlist"),
    path("reports/", views.reports_view, name="reports"),
    path("reports/history/", views.reports_history, name="reports_history"),
    path("search/", views.search_view, name="search"),

    path("admin-panel/", views.admin_dashboard, name="admin_dashboard"),
    path("admin-panel/students/", views.admin_students, name="admin_students"),
    path("admin-panel/products/", views.admin_products, name="admin_products"),
    path("admin-panel/rentals/", views.admin_rentals, name="admin_rentals"),
    path("admin-panel/resources/", views.admin_resources, name="admin_resources"),
    path("admin-panel/rewards/", views.admin_rewards, name="admin_rewards"),
    path("admin-panel/reports/", views.admin_reports, name="admin_reports"),
    path("admin-panel/password-resets/", views.admin_password_resets, name="admin_password_resets"),
]
