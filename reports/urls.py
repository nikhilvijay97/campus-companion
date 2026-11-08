from core.routers import OptionalSlashRouter

from .views import ReportViewSet

router = OptionalSlashRouter()
router.register("reports", ReportViewSet, basename="report")

urlpatterns = router.urls
