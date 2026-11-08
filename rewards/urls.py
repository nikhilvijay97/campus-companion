from django.urls import path

from .views import PointsView, RedeemView, RedemptionListView, RewardOptionsView

urlpatterns = [
    path("points", PointsView.as_view(), name="points"),
    path("redeem", RedeemView.as_view(), name="redeem"),
    path("redemptions", RedemptionListView.as_view(), name="redemptions"),
    path("reward-options", RewardOptionsView.as_view(), name="reward-options"),
]
