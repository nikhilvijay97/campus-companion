"""
Reward Engine — awards points when a SharedResource is approved, updates the
user's total points and contributor badge, logs history, and fires a
notification. Called explicitly by the admin-approval view/action rather than
via a signal, so it only ever runs once per approval and can return errors
to the caller (e.g. duplicate question paper rejection).

Point mutations always run inside a transaction on a row-locked user and use
F() expressions, so a concurrent admin approval cannot overwrite a redeem.
"""
from django.db import transaction
from django.db.models import F

from .models import REWARD_COST_MAP, REWARD_OPTIONS, REWARD_POINTS_MAP, RewardHistory


class DuplicateQuestionPaperError(Exception):
    """Raised when an approved Question Paper with the same combination exists."""


class AlreadyApprovedError(Exception):
    """Raised when trying to approve a resource that is already approved."""


def _locked_user(user_id):
    from accounts.models import User
    return User.objects.select_for_update().get(pk=user_id)


def _refresh_level(user_id):
    from accounts.models import User
    user = User.objects.get(pk=user_id)
    user.update_contributor_level(save=True)
    return user


@transaction.atomic
def approve_shared_resource(resource, admin_user=None):
    """
    Approve a SharedResource: run duplicate check (question papers only),
    award points, update contributor level, log history + audit, notify user.
    """
    from community.models import SharedResource
    from notifications.models import Notification
    from core.models import AuditLog

    if resource.approval_status == SharedResource.ApprovalStatus.APPROVED:
        raise AlreadyApprovedError("This resource is already approved.")

    if resource.is_duplicate_question_paper():
        resource.approval_status = SharedResource.ApprovalStatus.REJECTED
        resource.save(update_fields=["approval_status"])
        AuditLog.objects.create(
            actor=admin_user,
            action="DUPLICATE_REJECTION",
            description=f"Duplicate question paper rejected: {resource.title} (id={resource.pk})",
        )
        raise DuplicateQuestionPaperError("This question paper is already available.")

    points = REWARD_POINTS_MAP.get(resource.resource_type, 0)

    resource.approval_status = SharedResource.ApprovalStatus.APPROVED
    resource.reward_points_awarded = points
    resource.save(update_fields=["approval_status", "reward_points_awarded"])

    user = _locked_user(resource.uploader_id)
    from accounts.models import User
    User.objects.filter(pk=user.pk).update(reward_points=F("reward_points") + points)

    RewardHistory.objects.create(
        user=user,
        resource=resource,
        points=points,
        reason=resource.get_resource_type_display(),
        entry_type=RewardHistory.EntryType.EARN,
    )
    user.refresh_from_db(fields=["reward_points"])
    user.update_contributor_level(save=True)

    Notification.objects.create(
        user=user,
        title="Resource Approved",
        message=f'Your "{resource.title}" was approved. +{points} points awarded.',
        notification_type=Notification.NotificationType.SUCCESS,
    )

    AuditLog.objects.create(
        actor=admin_user,
        action="RESOURCE_APPROVAL",
        description=f"Approved resource {resource.title} (id={resource.pk}), +{points} pts to {user}",
    )
    return points


@transaction.atomic
def reject_shared_resource(resource, admin_user=None):
    """Reject a resource. If it was previously APPROVED, claw back its points."""
    from community.models import SharedResource
    from notifications.models import Notification
    from core.models import AuditLog

    user = _locked_user(resource.uploader_id)
    previously_approved = resource.approval_status == SharedResource.ApprovalStatus.APPROVED
    award = resource.reward_points_awarded or 0
    last_earn = RewardHistory.objects.filter(
        user=user,
        resource=resource,
        entry_type=RewardHistory.EntryType.EARN,
    ).order_by("-date").first()
    clawback_qs = RewardHistory.objects.filter(
        user=user,
        resource=resource,
        entry_type=RewardHistory.EntryType.CLAWBACK,
    )
    already_clawed_back = (
        clawback_qs.filter(date__gt=last_earn.date).exists() if last_earn else clawback_qs.exists()
    )

    clawed_back = 0
    if previously_approved and award > 0 and not already_clawed_back:
        clawed_back = min(award, user.reward_points)
        from accounts.models import User
        User.objects.filter(pk=user.pk).update(reward_points=F("reward_points") - clawed_back)
        RewardHistory.objects.create(
            user=user,
            resource=resource,
            points=-clawed_back,
            reason=f"Reversal for rejected resource: {resource.title}",
            entry_type=RewardHistory.EntryType.CLAWBACK,
        )
        user.refresh_from_db(fields=["reward_points"])

    resource.approval_status = SharedResource.ApprovalStatus.REJECTED
    resource.reward_points_awarded = 0
    resource.save(update_fields=["approval_status", "reward_points_awarded"])

    user.refresh_from_db(fields=["reward_points"])
    user.update_contributor_level(save=True)

    if previously_approved:
        Notification.objects.create(
            user=user,
            title="Resource Rejected",
            message=(
                f'Your previously approved resource "{resource.title}" was rejected. '
                + (f"{clawed_back} points were reversed." if clawed_back else "")
            ).strip(),
            notification_type=Notification.NotificationType.WARNING,
        )
    AuditLog.objects.create(
        actor=admin_user,
        action="RESOURCE_REJECTION",
        description=f"Rejected resource {resource.title} (id={resource.pk}), clawed back {clawed_back} pts",
    )
    return clawed_back


@transaction.atomic
def redeem_points(user, requested_points=None, reward_type=None):
    """Redeem a catalogue reward. Cost is always server-computed."""
    from .models import RewardRedemption

    if reward_type not in REWARD_COST_MAP:
        raise ValueError("Unknown reward type.")
    cost = REWARD_COST_MAP[reward_type]
    if cost <= 0:
        raise ValueError("This reward is not available.")

    # Lock the row and re-check the balance on the locked instance.
    locked = _locked_user(user.pk)
    if locked.reward_points < cost:
        raise ValueError("Not enough reward points.")

    from accounts.models import User
    User.objects.filter(pk=locked.pk).update(reward_points=F("reward_points") - cost)
    locked.refresh_from_db(fields=["reward_points"])

    redemption = RewardRedemption.objects.create(
        user=locked,
        requested_points=cost,
        reward_type=reward_type,
        status=RewardRedemption.Status.PENDING,
    )
    RewardHistory.objects.create(
        user=locked,
        points=-cost,
        reason=f"Redeemed: {reward_type}",
        entry_type=RewardHistory.EntryType.DEDUCT,
    )
    locked.update_contributor_level(save=True)
    # Keep the caller's in-memory instance in sync.
    user.reward_points = locked.reward_points
    user.contributor_level = locked.contributor_level
    return redemption


@transaction.atomic
def refund_redemption(redemption):
    """Refund the points for a rejected redemption exactly once."""
    from accounts.models import User

    user = _locked_user(redemption.user_id)
    User.objects.filter(pk=user.pk).update(reward_points=F("reward_points") + redemption.requested_points)
    RewardHistory.objects.create(
        user=user,
        points=redemption.requested_points,
        reason=f"Refund: {redemption.reward_type}",
        entry_type=RewardHistory.EntryType.REFUND,
    )
    user.refresh_from_db(fields=["reward_points"])
    # Recompute level from total earned (refund does not inflate it).
    user.update_contributor_level(save=True)
    return user


def reward_options_payload():
    return [
        {"reward_type": o["reward_type"], "label": o["label"], "cost": o["cost"]}
        for o in REWARD_OPTIONS
    ]
