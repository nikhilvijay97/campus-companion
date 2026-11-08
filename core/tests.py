"""End-to-end tests for the Campus Companion fixes (Section D1)."""
import io
import tempfile
from datetime import date, timedelta
from decimal import Decimal

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Department, Semester, Subject, User
from adminpanel.models import PasswordResetRequest
from chat.models import Message
from community.models import SharedResource
from core.models import AuditLog
from marketplace.models import Category, Product
from rental.models import RentalItem, RentalRequest
from reports.models import Report
from rewards.models import RewardHistory, RewardRedemption

MEDIA_ROOT = tempfile.mkdtemp(prefix="cc-test-media-")


def image_file(name="test.png"):
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (2, 2), (255, 255, 255)).save(buf, format="PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


def resource_file(name="notes.pdf"):
    return SimpleUploadedFile(name, b"%PDF-1.4 test", content_type="application/pdf")


def make_user(adm, email=None, staff=False, approved=True):
    user = User.objects.create_user(
        username=adm,
        admission_number=adm,
        college_email=email or f"{adm.lower()}@campus.edu",
        full_name=f"User {adm}",
        phone_number="9999999999",
        password="Str0ngPass!23",
        status=User.Status.APPROVED if approved else User.Status.PENDING,
        is_active=True if approved else False,
        is_staff=staff,
    )
    return user


@override_settings(MEDIA_ROOT=MEDIA_ROOT)
class BaseAPITest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.dept = Department.objects.create(department_name="MCA")
        cls.other_dept = Department.objects.create(department_name="MBA")
        cls.sem = Semester.objects.create(department=cls.dept, semester_name="Semester 1")
        cls.other_sem = Semester.objects.create(department=cls.other_dept, semester_name="Semester 1")
        cls.subject = Subject.objects.create(semester=cls.sem, subject_name="ADBMS")
        cls.category = Category.objects.create(category_name="Books")
        cls.admin = make_user("ADMINX", staff=True)
        cls.owner = make_user("OWNER1")
        cls.other = make_user("OTHER1")

    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def login(self, user):
        self.client.force_authenticate(user=user)
        return self.client

    def make_product(self, owner=None, status=Product.ApprovalStatus.APPROVED, **kwargs):
        return Product.objects.create(
            seller=owner or self.owner, category=self.category,
            product_name=kwargs.pop("product_name", "Test Product"),
            description="Desc", price=kwargs.pop("price", Decimal("100.00")),
            approval_status=status, **kwargs,
        )

    def make_resource(self, uploader=None, status=SharedResource.ApprovalStatus.PENDING, **kwargs):
        return SharedResource.objects.create(
            uploader=uploader or self.owner, department=self.dept, semester=self.sem,
            subject=self.subject,
            resource_type=kwargs.pop("resource_type", SharedResource.ResourceType.PDF_NOTES),
            title=kwargs.pop("title", "Notes"), file_path=resource_file(),
            approval_status=status, **kwargs,
        )

    def make_rental(self, owner=None, status=RentalItem.ApprovalStatus.APPROVED, **kwargs):
        return RentalItem.objects.create(
            owner=owner or self.owner, category=self.category,
            item_name=kwargs.pop("item_name", "Camera"),
            description="Nice", rent_price=Decimal("50.00"), deposit=Decimal("100.00"),
            available_from=date.today(), available_until=date.today() + timedelta(days=30),
            approval_status=status, **kwargs,
        )


class AuthFlowTests(BaseAPITest):
    def test_register_admin_approve_login(self):
        payload = {
            "full_name": "New Student", "admission_number": "NEW100",
            "college_email": "new100@campus.edu", "phone_number": "9876543210",
            "password": "Str0ngPass!23", "department": self.dept.id, "semester": self.sem.id,
            "student_id_card": image_file("id.png"),
        }
        res = self.client.post("/api/register", payload, format="multipart")
        self.assertEqual(res.status_code, 201, res.data)
        user = User.objects.get(admission_number="NEW100")
        self.assertEqual(user.status, User.Status.PENDING)
        self.assertFalse(user.is_active)

        # Cannot log in while pending.
        res = self.client.post("/api/login", {"username": "NEW100", "password": "Str0ngPass!23"})
        self.assertEqual(res.status_code, 400)

        self.login(self.admin).post("/api/approve-student", {"user_id": user.id, "action": "approve"})
        user.refresh_from_db()
        self.assertTrue(user.is_active)
        res = self.client.post("/api/login", {"username": "NEW100", "password": "Str0ngPass!23"})
        self.assertEqual(res.status_code, 200, res.data)
        self.assertIn("token", res.data)

    def test_registration_password_validation(self):
        payload = {
            "full_name": "Weak", "admission_number": "WEAK1",
            "college_email": "weak1@campus.edu", "phone_number": "9876543210",
            "password": "12345678", "department": self.dept.id, "semester": self.sem.id,
            "student_id_card": image_file(),
        }
        res = self.client.post("/api/register", payload, format="multipart")
        self.assertEqual(res.status_code, 400)
        self.assertIn("password", res.data)

    def test_semester_must_match_department(self):
        payload = {
            "full_name": "Mismatch", "admission_number": "MIS1",
            "college_email": "mis1@campus.edu", "phone_number": "9876543210",
            "password": "Str0ngPass!23", "department": self.dept.id,
            "semester": self.other_sem.id, "student_id_card": image_file(),
        }
        res = self.client.post("/api/register", payload, format="multipart")
        self.assertEqual(res.status_code, 400)
        self.assertIn("semester", res.data)

    def test_logout_without_token_is_safe(self):
        user = make_user("NOTOKEN")
        self.client.force_login(user)
        res = self.client.post("/api/logout")
        self.assertEqual(res.status_code, 200, res.data)


class PermissionTests(BaseAPITest):
    def test_anonymous_cannot_list_protected_endpoints(self):
        for path in ("/api/products", "/api/rentals", "/api/resources"):
            res = self.client.get(path)
            self.assertIn(res.status_code, (401, 403), f"{path} -> {res.status_code}")

    def test_public_lookup_endpoints(self):
        for path in ("/api/categories", "/api/departments", "/api/semesters", "/api/subjects"):
            self.assertEqual(self.client.get(path).status_code, 200, path)

    def test_resource_owner_vs_other_vs_staff(self):
        resource = self.make_resource(status=SharedResource.ApprovalStatus.APPROVED)
        self.login(self.other)
        self.assertEqual(self.client.patch(f"/api/resources/{resource.id}", {"title": "Hack"}, format="json").status_code, 403)
        self.login(self.owner)
        self.assertEqual(self.client.patch(f"/api/resources/{resource.id}", {"title": "Mine"}, format="json").status_code, 200)
        self.login(self.admin)
        self.assertEqual(self.client.patch(f"/api/resources/{resource.id}", {"title": "Staff"}, format="json").status_code, 200)

    def test_resource_protected_fields_blocked(self):
        resource = self.make_resource()
        self.login(self.owner)
        res = self.client.patch(f"/api/resources/{resource.id}", {"approval_status": "APPROVED"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_product_owner_vs_other(self):
        product = self.make_product()
        self.login(self.other)
        self.assertEqual(self.client.patch(f"/api/products/{product.id}", {"product_name": "X"}, format="json").status_code, 403)
        self.login(self.owner)
        self.assertEqual(self.client.patch(f"/api/products/{product.id}", {"product_name": "Y"}, format="json").status_code, 200)

    def test_rental_owner_vs_other(self):
        rental = self.make_rental()
        self.login(self.other)
        self.assertEqual(self.client.patch(f"/api/rentals/{rental.id}", {"item_name": "X"}, format="json").status_code, 403)
        self.login(self.owner)
        self.assertEqual(self.client.patch(f"/api/rentals/{rental.id}", {"item_name": "Y"}, format="json").status_code, 200)


class ApprovalResetTests(BaseAPITest):
    def test_product_material_edit_resets_approval(self):
        product = self.make_product()
        self.login(self.owner)
        self.client.patch(f"/api/products/{product.id}", {"product_name": "Renamed"}, format="json")
        product.refresh_from_db()
        self.assertEqual(product.approval_status, Product.ApprovalStatus.PENDING)

    def test_product_price_only_edit_keeps_approval(self):
        product = self.make_product()
        self.login(self.owner)
        self.client.patch(f"/api/products/{product.id}", {"price": "90.00"}, format="json")
        product.refresh_from_db()
        self.assertEqual(product.approval_status, Product.ApprovalStatus.APPROVED)

    def test_rental_edit_resets_approval(self):
        rental = self.make_rental()
        self.login(self.owner)
        self.client.patch(f"/api/rentals/{rental.id}", {"rent_item": "x", "description": "New"}, format="json")
        rental.refresh_from_db()
        self.assertEqual(rental.approval_status, RentalItem.ApprovalStatus.PENDING)

    def test_approved_resource_edit_resets_without_losing_points(self):
        resource = self.make_resource(status=SharedResource.ApprovalStatus.APPROVED)
        resource.reward_points_awarded = 80
        resource.save(update_fields=["reward_points_awarded"])
        self.login(self.owner)
        self.client.patch(f"/api/resources/{resource.id}", {"title": "Edited title"}, format="json")
        resource.refresh_from_db()
        self.assertEqual(resource.approval_status, SharedResource.ApprovalStatus.PENDING)
        self.assertEqual(resource.reward_points_awarded, 80)


class RewardFlowTests(BaseAPITest):
    def test_full_reward_flow(self):
        resource = self.make_resource(resource_type=SharedResource.ResourceType.HANDWRITTEN_NOTES)
        self.login(self.admin)
        res = self.client.post("/api/approve-resource", {"resource_id": resource.id, "action": "approve"})
        self.assertEqual(res.status_code, 200, res.data)
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.reward_points, 100)

        # Re-approving is idempotent and clearly reported.
        res = self.client.post("/api/approve-resource", {"resource_id": resource.id, "action": "approve"})
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data.get("already_approved"))
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.reward_points, 100)

        self.login(self.owner)
        opts = self.client.get("/api/reward-options")
        self.assertEqual(len(opts.data["results"]), 4)
        # Client-sent cost is ignored; server charges the catalogue cost (100).
        res = self.client.post("/api/redeem", {
            "reward_type": "Campus Cafe Voucher (₹100)", "requested_points": 1,
        }, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["requested_points"], 100)
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.reward_points, 0)
        self.assertEqual(self.owner.contributor_level, User.ContributorLevel.BRONZE)

        # Own redemption history endpoint.
        hist = self.client.get("/api/redemptions")
        self.assertEqual(len(hist.data["results"]), 1)

        redemption_id = res.data["id"]
        self.login(self.admin)
        res = self.client.post("/api/approve-redemption", {"redemption_id": redemption_id, "action": "reject"})
        self.assertEqual(res.status_code, 200)
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.reward_points, 100)
        # Refund does not inflate level above what was earned (100 -> Bronze).
        self.assertEqual(self.owner.contributor_level, User.ContributorLevel.BRONZE)

        # Second action on the same redemption is rejected (no double refund).
        res = self.client.post("/api/approve-redemption", {"redemption_id": redemption_id, "action": "reject"})
        self.assertEqual(res.status_code, 400)
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.reward_points, 100)

    def test_insufficient_points(self):
        self.login(self.owner)
        res = self.client.post("/api/redeem", {"reward_type": "Campus Store Discount (10%)"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_unknown_reward_rejected(self):
        self.login(self.owner)
        res = self.client.post("/api/redeem", {"reward_type": "Free Car"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_rejecting_approved_resource_claws_back(self):
        resource = self.make_resource()
        self.login(self.admin)
        self.client.post("/api/approve-resource", {"resource_id": resource.id, "action": "approve"})
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.reward_points, 80)
        res = self.client.post("/api/approve-resource", {"resource_id": resource.id, "action": "reject"})
        self.assertEqual(res.status_code, 200)
        self.owner.refresh_from_db()
        resource.refresh_from_db()
        self.assertEqual(self.owner.reward_points, 0)
        self.assertEqual(resource.approval_status, SharedResource.ApprovalStatus.REJECTED)
        self.assertTrue(RewardHistory.objects.filter(
            user=self.owner, entry_type=RewardHistory.EntryType.CLAWBACK, points=-80
        ).exists())

    def test_contributor_level_uses_total_earned(self):
        # 500 earned points => Silver, even after spending them.
        RewardHistory.objects.create(
            user=self.owner, points=500, reason="Seed",
            entry_type=RewardHistory.EntryType.EARN,
        )
        self.owner.reward_points = 500
        self.owner.save(update_fields=["reward_points"])
        self.owner.update_contributor_level()
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.contributor_level, User.ContributorLevel.SILVER)

        # Redeem with a manually created redemption + deduction history.
        self.owner.reward_points = 0
        self.owner.save(update_fields=["reward_points"])
        RewardHistory.objects.create(
            user=self.owner, points=-300, reason="Redeemed",
            entry_type=RewardHistory.EntryType.DEDUCT,
        )
        self.owner.update_contributor_level()
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.contributor_level, User.ContributorLevel.SILVER)


class DuplicateQuestionPaperTests(BaseAPITest):
    def _qp(self, exam_type="End Semester", year=2024):
        return SharedResource.objects.create(
            uploader=self.owner, department=self.dept, semester=self.sem,
            subject=self.subject, resource_type=SharedResource.ResourceType.QUESTION_PAPER,
            title="QP", exam_type=exam_type, exam_year=year,
            file_path=resource_file(), approval_status=SharedResource.ApprovalStatus.APPROVED,
        )

    def test_duplicate_check_normalises_case_and_space(self):
        self._qp()
        self.login(self.other)
        res = self.client.post("/api/resources/duplicate-check", {
            "department": self.dept.id, "semester": self.sem.id, "subject": self.subject.id,
            "exam_type": "  end semester ", "exam_year": 2024,
        }, format="json")
        self.assertEqual(res.status_code, 409, res.data)

    def test_upload_duplicate_is_rejected(self):
        self._qp()
        self.login(self.other)
        res = self.client.post("/api/upload-resource", {
            "department": self.dept.id, "semester": self.sem.id, "subject": self.subject.id,
            "resource_type": "QUESTION_PAPER", "title": "Dup", "exam_type": "end semester",
            "exam_year": 2024, "file_path": resource_file("dup.pdf"),
        }, format="multipart")
        self.assertEqual(res.status_code, 201, res.data)
        created = SharedResource.objects.get(pk=res.data["id"])
        self.assertEqual(created.approval_status, SharedResource.ApprovalStatus.REJECTED)


class RentalTests(BaseAPITest):
    def test_request_accept_overlap_complete(self):
        rental = self.make_rental()
        self.login(self.other)
        payload = {
            "rental_item": rental.id,
            "rental_start": str(date.today() + timedelta(days=1)),
            "rental_end": str(date.today() + timedelta(days=5)),
        }
        res = self.client.post("/api/rental-request", payload, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        req_id = res.data["id"]

        # Requester cannot accept their own request.
        self.assertEqual(self.client.post(f"/api/rental-request/{req_id}/accept").status_code, 403)

        self.login(self.owner)
        res = self.client.post(f"/api/rental-request/{req_id}/accept")
        self.assertEqual(res.status_code, 200, res.data)

        # Second overlapping request is refused at creation.
        self.login(make_user("THIRD1"))
        overlap = dict(payload, rental_start=str(date.today() + timedelta(days=2)),
                       rental_end=str(date.today() + timedelta(days=3)))
        res = self.client.post("/api/rental-request", overlap, format="json")
        self.assertEqual(res.status_code, 400)

        self.login(self.owner)
        self.assertEqual(self.client.post(f"/api/rental-request/{req_id}/complete").status_code, 200)

    def test_request_own_item_and_out_of_window(self):
        rental = self.make_rental()
        self.login(self.owner)
        res = self.client.post("/api/rental-request", {
            "rental_item": rental.id,
            "rental_start": str(date.today() + timedelta(days=1)),
            "rental_end": str(date.today() + timedelta(days=2)),
        }, format="json")
        self.assertEqual(res.status_code, 400)

        self.login(self.other)
        res = self.client.post("/api/rental-request", {
            "rental_item": rental.id,
            "rental_start": str(date.today() + timedelta(days=60)),
            "rental_end": str(date.today() + timedelta(days=70)),
        }, format="json")
        self.assertEqual(res.status_code, 400)

    def test_unapproved_rental_cannot_be_requested(self):
        rental = self.make_rental(status=RentalItem.ApprovalStatus.PENDING)
        self.login(self.other)
        res = self.client.post("/api/rental-request", {
            "rental_item": rental.id,
            "rental_start": str(date.today() + timedelta(days=1)),
            "rental_end": str(date.today() + timedelta(days=2)),
        }, format="json")
        self.assertEqual(res.status_code, 400)

    def test_generic_patch_disabled_and_cancel(self):
        rental = self.make_rental()
        self.login(self.other)
        res = self.client.post("/api/rental-request", {
            "rental_item": rental.id,
            "rental_start": str(date.today() + timedelta(days=1)),
            "rental_end": str(date.today() + timedelta(days=2)),
        }, format="json")
        req_id = res.data["id"]
        self.assertEqual(self.client.put(f"/api/rental-request/{req_id}", {}, format="json").status_code, 405)
        self.assertEqual(self.client.post(f"/api/rental-request/{req_id}/cancel").status_code, 200)

    def test_rental_admin_approval_endpoint(self):
        rental = self.make_rental(status=RentalItem.ApprovalStatus.PENDING)
        self.login(self.admin)
        res = self.client.post("/api/approve-rental", {"rental_id": rental.id, "action": "approve"})
        self.assertEqual(res.status_code, 200, res.data)
        rental.refresh_from_db()
        self.assertEqual(rental.approval_status, RentalItem.ApprovalStatus.APPROVED)
        self.assertTrue(AuditLog.objects.filter(action="RENTAL_APPROVAL").exists())


class ChatTests(BaseAPITest):
    def test_unread_counts_and_thread_read_state(self):
        self.login(self.other)
        self.client.post("/api/send-message", {"receiver": self.owner.id, "message": "hello"}, format="json")
        msg = Message.objects.first()
        self.assertFalse(msg.is_read)

        # Inbox view must NOT mark read.
        self.login(self.owner)
        res = self.client.get("/api/messages")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["sender_name"], self.other.full_name)
        self.assertFalse(Message.objects.get(pk=msg.id).is_read)

        # Thread view marks only that thread as read.
        res = self.client.get(f"/api/messages?with={self.other.id}")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(Message.objects.get(pk=msg.id).is_read)

    def test_receiver_name_returned_for_sent_only_thread(self):
        self.login(self.owner)
        self.client.post("/api/send-message", {"receiver": self.other.id, "message": "hi"}, format="json")
        self.login(self.owner)
        res = self.client.get("/api/messages")
        self.assertEqual(res.data[0]["receiver_name"], self.other.full_name)

    def test_message_validation(self):
        self.login(self.owner)
        self.assertEqual(self.client.post("/api/send-message", {"receiver": self.owner.id, "message": "x"}, format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/send-message", {"receiver": self.other.id}, format="json").status_code, 400)
        self.other.is_active = False
        self.other.save(update_fields=["is_active"])
        self.assertEqual(self.client.post("/api/send-message", {"receiver": self.other.id, "message": "x"}, format="json").status_code, 400)

    def test_chat_image_validation(self):
        self.login(self.owner)
        bad = SimpleUploadedFile("bad.exe", b"x", content_type="application/octet-stream")
        res = self.client.post("/api/send-message", {"receiver": self.other.id, "image": bad}, format="multipart")
        self.assertEqual(res.status_code, 400)


class WishlistTests(BaseAPITest):
    def test_wishlist_rules(self):
        product = self.make_product()
        self.login(self.other)
        self.assertEqual(self.client.post("/api/wishlist/add", {"product": product.id}, format="json").status_code, 201)
        self.assertEqual(self.client.post("/api/wishlist/add", {"product": product.id}, format="json").status_code, 200)

        pending = self.make_product(status=Product.ApprovalStatus.PENDING, product_name="Pending")
        self.assertEqual(self.client.post("/api/wishlist/add", {"product": pending.id}, format="json").status_code, 400)

        self.login(self.owner)
        self.assertEqual(self.client.post("/api/wishlist/add", {"product": product.id}, format="json").status_code, 400)

        # Unapproved products disappear from the list.
        product.approval_status = Product.ApprovalStatus.PENDING
        product.save(update_fields=["approval_status"])
        self.login(self.other)
        self.assertEqual(self.client.get("/api/wishlist").data, [])

    def test_price_drop_notifies_wisher(self):
        product = self.make_product(price=Decimal("500.00"))
        self.login(self.other)
        self.client.post("/api/wishlist/add", {"product": product.id}, format="json")
        from notifications.models import Notification
        self.login(self.owner)
        self.client.patch(f"/api/products/{product.id}", {"price": "300.00"}, format="json")
        self.assertTrue(Notification.objects.filter(user=self.other, title="Wishlist Price Drop").exists())


class ReportTests(BaseAPITest):
    def test_report_requires_target(self):
        self.login(self.other)
        res = self.client.post("/api/reports", {"reason": "SPAM"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_resolve_delete_resource_target(self):
        resource = self.make_resource(status=SharedResource.ApprovalStatus.APPROVED)
        self.login(self.other)
        res = self.client.post("/api/reports", {
            "resource": resource.id, "reason": "INAPPROPRIATE_NOTES", "details": "bad",
        }, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["target_name"], resource.title)
        report = Report.objects.get(pk=res.data["id"])
        self.login(self.admin)
        res = self.client.post("/api/resolve-report", {"report_id": report.id, "action": "delete_content"})
        self.assertEqual(res.status_code, 200, res.data)
        resource.refresh_from_db()
        report.refresh_from_db()
        self.assertTrue(resource.is_deleted)
        self.assertEqual(report.status, Report.Status.DELETED)

    def test_resolve_suspend_and_restore(self):
        product = self.make_product()
        self.login(self.other)
        res = self.client.post("/api/reports", {"product": product.id, "reason": "SPAM"}, format="json")
        report = Report.objects.get(pk=res.data["id"])
        self.login(self.admin)
        res = self.client.post("/api/resolve-report", {"report_id": report.id, "action": "suspend_user"})
        self.assertEqual(res.status_code, 200)
        self.owner.refresh_from_db()
        self.assertFalse(self.owner.is_active)
        self.assertEqual(Report.objects.get(pk=report.id).status, Report.Status.USER_SUSPENDED)

        res = self.client.post("/api/admin/restore-user", {"user_id": self.owner.id})
        self.assertEqual(res.status_code, 200)
        self.owner.refresh_from_db()
        self.assertTrue(self.owner.is_active)

    def test_cannot_suspend_staff_and_missing_target(self):
        product = self.make_product(owner=self.admin)
        self.login(self.other)
        res = self.client.post("/api/reports", {"product": product.id, "reason": "SPAM"}, format="json")
        report = Report.objects.get(pk=res.data["id"])
        self.login(self.admin)
        self.assertEqual(
            self.client.post("/api/resolve-report", {"report_id": report.id, "action": "suspend_user"}).status_code,
            400,
        )

        targetless = Report.objects.create(reporter=self.other, reason="SPAM")
        res = self.client.post("/api/resolve-report", {"report_id": targetless.id, "action": "delete_content"})
        self.assertEqual(res.status_code, 400)
        targetless.refresh_from_db()
        self.assertEqual(targetless.status, Report.Status.OPEN)


class AdminPaginationTests(BaseAPITest):
    def test_pending_products_reachable_beyond_page_one(self):
        for i in range(15):
            self.make_product(status=Product.ApprovalStatus.PENDING, product_name=f"P{i}")
        self.make_product(status=Product.ApprovalStatus.APPROVED, product_name="Approved")
        self.login(self.admin)
        res = self.client.get("/api/products?approval_status=PENDING&page=1")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data["results"]), 12)
        self.assertIsNotNone(res.data["next"])
        res2 = self.client.get("/api/products?approval_status=PENDING&page=2")
        self.assertEqual(len(res2.data["results"]), 3)
        self.assertTrue(all(p["approval_status"] == "PENDING" for p in res2.data["results"]))

    def test_resources_and_rentals_status_filter(self):
        for i in range(13):
            self.make_resource(title=f"R{i}")
        self.login(self.admin)
        res = self.client.get("/api/resources?approval_status=PENDING")
        self.assertEqual(len(res.data["results"]), 12)
        self.assertIsNotNone(res.data["next"])

        for i in range(13):
            self.make_rental(status=RentalItem.ApprovalStatus.PENDING, item_name=f"T{i}")
        res = self.client.get("/api/rentals?approval_status=PENDING")
        self.assertEqual(len(res.data["results"]), 12)
        self.assertIsNotNone(res.data["next"])

    def test_students_paginated(self):
        for i in range(14):
            make_user(f"PAG{i}", approved=False)
        self.login(self.admin)
        res = self.client.get("/api/admin/students?status=PENDING")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data["results"]), 12)
        self.assertIsNotNone(res.data["next"])

    def test_reports_status_filter(self):
        for i in range(13):
            Report.objects.create(reporter=self.other, reason="SPAM")
        Report.objects.create(reporter=self.other, reason="SPAM", status=Report.Status.DISMISSED)
        self.login(self.admin)
        res = self.client.get("/api/reports?status=OPEN")
        self.assertEqual(len(res.data["results"]), 12)
        self.assertIsNotNone(res.data["next"])


class ForgotPasswordTests(BaseAPITest):
    def test_forgot_password_generic_and_admin_reset(self):
        res = self.client.post("/api/forgot-password", {
            "admission_number": "NOPE", "college_email": "nope@campus.edu",
        }, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertIn("If these details match", res.data["detail"])
        self.assertEqual(PasswordResetRequest.objects.count(), 0)

        res = self.client.post("/api/forgot-password", {
            "admission_number": self.owner.admission_number,
            "college_email": self.owner.college_email,
        }, format="json")
        self.assertEqual(res.status_code, 200)
        pr = PasswordResetRequest.objects.get()
        self.assertEqual(pr.status, PasswordResetRequest.Status.PENDING)

        self.login(self.admin)
        res = self.client.get("/api/admin/password-resets?status=PENDING")
        self.assertEqual(len(res.data["results"]), 1)
        res = self.client.post(f"/api/admin/password-resets/{pr.id}", {"action": "set_temp_password"}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        temp = res.data["temporary_password"]
        pr.refresh_from_db()
        self.assertEqual(pr.status, PasswordResetRequest.Status.HANDLED)

        self.client.force_authenticate(user=None)
        cache.clear()
        res = self.client.post("/api/login", {"username": self.owner.admission_number, "password": temp})
        self.assertEqual(res.status_code, 200, res.data)


@override_settings(MEDIA_ROOT=MEDIA_ROOT)
class ProductViewCountTests(BaseAPITest):
    def test_view_count_increments_once_not_for_owner(self):
        product = self.make_product()
        self.login(self.other)
        res = self.client.get(f"/api/products/{product.id}")
        self.assertEqual(res.data["views_count"], 1)
        product.refresh_from_db()
        self.assertEqual(product.views_count, 1)
        self.login(self.owner)
        self.client.get(f"/api/products/{product.id}")
        product.refresh_from_db()
        self.assertEqual(product.views_count, 1)


@override_settings(MEDIA_ROOT=MEDIA_ROOT)
class FrontendSmokeTests(BaseAPITest):
    STUDENT_PAGES = [
        "/dashboard/", "/profile/", "/profile/edit/", "/marketplace/", "/marketplace/mine/",
        "/marketplace/upload/", "/marketplace/1/", "/marketplace/1/edit/", "/rentals/",
        "/rentals/mine/", "/rentals/upload/", "/rentals/1/", "/rentals/1/edit/",
        "/community/", "/community/upload/", "/rewards/", "/notifications/", "/chat/",
        "/chat/2/", "/wishlist/", "/reports/", "/reports/history/", "/search/",
    ]
    ADMIN_PAGES = [
        "/admin-panel/", "/admin-panel/students/", "/admin-panel/products/",
        "/admin-panel/rentals/", "/admin-panel/resources/", "/admin-panel/rewards/",
        "/admin-panel/reports/", "/admin-panel/password-resets/",
    ]

    def test_public_pages(self):
        for path in ("/", "/login/", "/register/", "/forgot-password/", "/logout/"):
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200, path)

    def test_student_pages_and_js(self):
        self.client.force_login(self.owner)
        for path in self.STUDENT_PAGES:
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200, path)
        js = self.client.get("/static/js/pages/rewards.js")
        self.assertEqual(js.status_code, 200)

    def test_admin_pages(self):
        self.client.force_login(self.admin)
        for path in self.ADMIN_PAGES:
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200, path)

    @override_settings(DEBUG=False, ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
    def test_pages_with_debug_false_and_whitenoise(self):
        self.client.force_login(self.owner)
        for path in ("/dashboard/", "/marketplace/", "/profile/", "/rewards/"):
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200, path)
        js = self.client.get("/static/js/pages/rewards.js")
        self.assertEqual(js.status_code, 200)

    @override_settings(DEBUG=False, ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
    def test_admin_pages_with_debug_false(self):
        self.client.force_login(self.admin)
        for path in self.ADMIN_PAGES:
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200, path)
