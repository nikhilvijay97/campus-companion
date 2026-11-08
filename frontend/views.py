"""
Campus Companion — frontend (page shell) views.

These views deliberately contain almost no business logic. They render an
HTML shell for each page; all data comes from the existing DRF endpoints
under /api/, fetched client-side by static/js/*.js. This keeps a single
source of truth for models/serializers/permissions/validation.
"""
from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.contrib.auth.views import redirect_to_login
from django.shortcuts import render, redirect


def public_or_redirect(view_func):
    """If already logged in, bounce away from guest-only pages (login/register/landing)."""
    def wrapper(request, *args, **kwargs):
        if request.user.is_authenticated:
            return redirect("frontend:dashboard")
        return view_func(request, *args, **kwargs)
    return wrapper


def staff_required(view_func):
    def wrapper(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return redirect_to_login(request.get_full_path(), "frontend:login")
        if not request.user.is_staff:
            return redirect("frontend:dashboard")
        return view_func(request, *args, **kwargs)
    return wrapper


def page(template_name, section=None, title="Campus Companion"):
    """Factory for simple context-only pages."""
    def view(request, **kwargs):
        ctx = {"section": section, "page_title": title, **kwargs}
        return render(request, template_name, ctx)
    return view


# ---------------------------------------------------------------- Public ---
@public_or_redirect
def landing(request):
    return render(request, "frontend/landing.html", {"section": "landing", "page_title": "Campus Companion — Where Students Connect"})


@public_or_redirect
def login_view(request):
    return render(request, "frontend/login.html", {"section": "login", "page_title": "Login — Campus Companion"})


@public_or_redirect
def register_view(request):
    return render(request, "frontend/register.html", {"section": "register", "page_title": "Register — Campus Companion"})


@public_or_redirect
def forgot_password_view(request):
    return render(request, "frontend/forgot_password.html", {"section": "forgot", "page_title": "Forgot Password"})


def logout_view(request):
    return render(request, "frontend/logout.html", {"page_title": "Logging out…"})


# --------------------------------------------------------------- Private ---
dashboard = login_required(page("frontend/dashboard.html", "dashboard", "Dashboard"), login_url="frontend:login")
profile = login_required(page("frontend/profile.html", "profile", "My Profile"), login_url="frontend:login")
profile_edit = login_required(page("frontend/profile_edit.html", "profile", "Edit Profile"), login_url="frontend:login")

marketplace_list = login_required(page("frontend/marketplace_list.html", "marketplace", "Marketplace"), login_url="frontend:login")
marketplace_upload = login_required(page("frontend/marketplace_form.html", "marketplace", "Sell an Item"), login_url="frontend:login")
marketplace_my = login_required(page("frontend/marketplace_my.html", "marketplace", "My Listings"), login_url="frontend:login")


@login_required(login_url="frontend:login")
def marketplace_detail(request, pk):
    return render(request, "frontend/marketplace_detail.html", {"section": "marketplace", "page_title": "Product Details", "product_id": pk})


@login_required(login_url="frontend:login")
def marketplace_edit(request, pk):
    return render(request, "frontend/marketplace_form.html", {"section": "marketplace", "page_title": "Edit Listing", "product_id": pk})


rental_list = login_required(page("frontend/rental_list.html", "rental", "Rentals"), login_url="frontend:login")
rental_upload = login_required(page("frontend/rental_form.html", "rental", "List an Item for Rent"), login_url="frontend:login")
rental_my = login_required(page("frontend/rental_my.html", "rental", "My Rentals"), login_url="frontend:login")


@login_required(login_url="frontend:login")
def rental_detail(request, pk):
    return render(request, "frontend/rental_detail.html", {"section": "rental", "page_title": "Rental Details", "rental_id": pk})


@login_required(login_url="frontend:login")
def rental_edit(request, pk):
    return render(request, "frontend/rental_form.html", {"section": "rental", "page_title": "Edit Rental Listing", "rental_id": pk})


community_list = login_required(page("frontend/community_list.html", "community", "Community Resources"), login_url="frontend:login")
community_upload = login_required(page("frontend/community_upload.html", "community", "Share a Resource"), login_url="frontend:login")

rewards_view = login_required(page("frontend/rewards.html", "rewards", "Rewards"), login_url="frontend:login")
notifications_view = login_required(page("frontend/notifications.html", "notifications", "Notifications"), login_url="frontend:login")

chat_inbox = login_required(page("frontend/chat_inbox.html", "chat", "Messages"), login_url="frontend:login")


@login_required(login_url="frontend:login")
def chat_conversation(request, user_id):
    return render(request, "frontend/chat_conversation.html", {"section": "chat", "page_title": "Conversation", "other_id": user_id})


wishlist_view = login_required(page("frontend/wishlist.html", "wishlist", "Wishlist"), login_url="frontend:login")
reports_view = login_required(page("frontend/reports.html", "reports", "Report a Problem"), login_url="frontend:login")
reports_history = login_required(page("frontend/reports_history.html", "reports", "My Reports"), login_url="frontend:login")
search_view = login_required(page("frontend/search.html", "search", "Search"), login_url="frontend:login")

# ------------------------------------------------------------ Admin panel --
admin_dashboard = staff_required(page("frontend/admin/dashboard.html", "admin-dashboard", "Admin Dashboard"))
admin_students = staff_required(page("frontend/admin/students.html", "admin-students", "Student Approvals"))
admin_products = staff_required(page("frontend/admin/products.html", "admin-products", "Product Approvals"))
admin_rentals = staff_required(page("frontend/admin/rentals.html", "admin-rentals", "Rental Approvals"))
admin_resources = staff_required(page("frontend/admin/resources.html", "admin-resources", "Resource Approvals"))
admin_rewards = staff_required(page("frontend/admin/rewards.html", "admin-rewards", "Reward Redemptions"))
admin_reports = staff_required(page("frontend/admin/reports.html", "admin-reports", "Reports Management"))
admin_password_resets = staff_required(page(
    "frontend/admin/password_resets.html", "admin-password-resets", "Password Reset Requests"
))
