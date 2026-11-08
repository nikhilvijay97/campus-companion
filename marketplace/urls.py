from core.routers import OptionalSlashRouter

from .views import CategoryViewSet, ProductViewSet

router = OptionalSlashRouter()
router.register("categories", CategoryViewSet, basename="category")
router.register("products", ProductViewSet, basename="product")

urlpatterns = router.urls
