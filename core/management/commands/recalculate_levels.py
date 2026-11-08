from django.core.management.base import BaseCommand
from django.db.models import Sum

from accounts.models import User
from rewards.models import RewardHistory


class Command(BaseCommand):
    help = "Recalculate contributor levels from total points earned."

    def handle(self, *args, **options):
        changed = 0
        for user in User.objects.all():
            before = user.contributor_level
            user.update_contributor_level(save=True)
            if user.contributor_level != before:
                changed += 1
                self.stdout.write(f"{user.admission_number}: {before} -> {user.contributor_level}")
        self.stdout.write(self.style.SUCCESS(f"Recalculated levels; {changed} user(s) changed."))
