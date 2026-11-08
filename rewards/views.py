from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import RewardHistory, RewardRedemption
from .serializers import (
    PointsSummarySerializer, RedeemSerializer, RewardRedemptionSerializer,
)
from .services import redeem_points, reward_options_payload


class PointsView(APIView):
    """GET /api/points — current points, badge, total earned, and history."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        history = RewardHistory.objects.filter(user=user)[:100]
        data = {
            "reward_points": user.reward_points,
            "contributor_level": user.contributor_level,
            "total_earned": user.total_points_earned(),
            "history": history,
        }
        return Response(PointsSummarySerializer(data).data)


class RewardOptionsView(APIView):
    """GET /api/reward-options — server-side catalogue (names + costs)."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({"results": reward_options_payload()})


class RedemptionListView(APIView):
    """GET /api/redemptions — the current student's own redemption requests."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = RewardRedemption.objects.filter(user=request.user)
        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)
        return Response({"results": RewardRedemptionSerializer(qs, many=True).data})


class RedeemView(APIView):
    """POST /api/redeem — { reward_type }. Cost is always computed server-side."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = RedeemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            redemption = redeem_points(
                request.user,
                reward_type=serializer.validated_data["reward_type"],
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(RewardRedemptionSerializer(redemption).data, status=status.HTTP_201_CREATED)
