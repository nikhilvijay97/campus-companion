from django.db import migrations
from django.db.models import Q, Sum


def recalc_levels(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    RewardHistory = apps.get_model("rewards", "RewardHistory")

    for user in User.objects.all():
        total = (
            RewardHistory.objects.filter(
                user=user, entry_type="EARN", points__gt=0
            ).aggregate(total=Sum("points"))["total"]
            or 0
        )
        if total >= 2000:
            level = "PLATINUM"
        elif total >= 1000:
            level = "GOLD"
        elif total >= 500:
            level = "SILVER"
        else:
            level = "BRONZE"
        if user.contributor_level != level:
            user.contributor_level = level
            user.save(update_fields=["contributor_level"])


class Migration(migrations.Migration):
    dependencies = [
        ("rewards", "0002_rewardhistory_entry_type"),
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(recalc_levels, migrations.RunPython.noop),
    ]
