from rest_framework.permissions import BasePermission, SAFE_METHODS


class IsApprovedStudent(BasePermission):
    """Authenticated users may read; only verified (Approved) students may write."""
    message = "Only verified students can perform this action."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.method in SAFE_METHODS:
            return True
        return bool(request.user.is_staff or request.user.is_approved())


class IsOwnerOrReadOnly(BasePermission):
    owner_field = "seller"

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        if request.user and request.user.is_staff:
            return True
        owner = (
            getattr(obj, self.owner_field, None)
            or getattr(obj, "owner", None)
            or getattr(obj, "uploader", None)
            or getattr(obj, "seller", None)
        )
        return owner == request.user


class IsOwnerOrStaff(BasePermission):
    """Object-level permission for resources: uploader or staff only."""

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        if request.user and request.user.is_staff:
            return True
        return getattr(obj, "uploader", None) == request.user


class IsAdminRole(BasePermission):
    """Students cannot access admin routes."""
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)
