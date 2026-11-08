from core.routers import OptionalSlashRouter

from .views import RentalItemViewSet, RentalRequestViewSet

router = OptionalSlashRouter()
router.register("rentals", RentalItemViewSet, basename="rental-item")
router.register("rental-request", RentalRequestViewSet, basename="rental-request")

urlpatterns = router.urls
