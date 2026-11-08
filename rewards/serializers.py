from rest_framework import serializers

from .models import REWARD_COST_MAP, RewardHistory, RewardRedemption


class RewardHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = RewardHistory
        fields = ["id", "resource", "points", "reason", "entry_type", "date"]


class RewardRedemptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = RewardRedemption
        fields = ["id", "requested_points", "reward_type", "status", "date"]
        read_only_fields = ["requested_points", "status", "date"]


class RedeemSerializer(serializers.Serializer):
    reward_type = serializers.CharField()

    def validate_reward_type(self, value):
        if value not in REWARD_COST_MAP:
            raise serializers.ValidationError("Choose a valid reward option.")
        return value


class PointsSummarySerializer(serializers.Serializer):
    reward_points = serializers.IntegerField()
    contributor_level = serializers.CharField()
    total_earned = serializers.IntegerField()
    history = RewardHistorySerializer(many=True)
