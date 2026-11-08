from django.urls import path
from core.routers import OptionalSlashRouter

from .views import SharedResourceViewSet, DuplicateCheckView

router = OptionalSlashRouter()
router.register("resources", SharedResourceViewSet, basename="resource")

urlpatterns = [
    path("upload-resource", SharedResourceViewSet.as_view({"post": "create"}), name="upload-resource"),
    path("resources/duplicate-check", DuplicateCheckView.as_view(), name="duplicate-check"),
] + router.urls
