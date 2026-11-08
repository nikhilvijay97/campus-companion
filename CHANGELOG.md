# Campus Companion — Fix Changelog

All changes preserve the existing Django 5.2 + DRF stack, app names, URL
names, `/api/` routes and frontend routes.

## Section A — Security / permissions

| ID | Fix | Files changed |
|---|---|---|
| A1 | `SharedResourceViewSet` now enforces object-level ownership (uploader or staff). Protected fields (`approval_status`, `uploader`, `reward_points_awarded`, `download_count`) are rejected with 400. Editing an APPROVED resource's title or file resets it to PENDING while keeping awarded points. | `core/permissions.py`, `community/views.py` |
| A2 | `/api/products`, `/api/rentals`, `/api/resources` now require authentication (401/403, never 500 for `AnonymousUser`). `/api/categories`, `/api/departments`, `/api/semesters`, `/api/subjects` stay public. `IsApprovedStudent` no longer treats anonymous safe requests as allowed. | `core/permissions.py`, `marketplace/views.py`, `rental/views.py`, `community/views.py` |
| A3 | Editing material fields/images on an APPROVED product or rental resets it to PENDING and notifies the owner. Price-only product edits keep approval, and the wishlist price-drop signal still fires. | `marketplace/serializers.py`, `rental/serializers.py`, `marketplace/signals.py` (unchanged, still fires) |
| A4 | Wishlist add only accepts approved, active, non-deleted products not owned by the user; list excludes unavailable products; duplicate add returns 200, new add 201. | `wishlist/serializers.py`, `wishlist/views.py` |
| A5 | Logout no longer raises when the user has no DRF token (session-only login); it always ends and flushes the session. | `accounts/views.py` |
| A6 | Profile photo is validated on registration and profile update (extension + 5 MB). Selected semester must belong to the selected department. | `accounts/serializers.py` |
| A7 | Chat uploads use the shared image validator (type + 5 MB); empty messages are rejected; self-messaging and messaging deleted/inactive users are blocked. | `chat/serializers.py`, `chat/views.py` |

## Section B — Missing features

| ID | Fix | Files changed |
|---|---|---|
| B1 | New staff-only `POST /api/approve-rental` with owner notification + `AuditLog` entry. Admin Rentals page now has Pending/Approved/Rejected tabs with Approve/Reject. | `adminpanel/views.py`, `adminpanel/urls.py`, `templates/frontend/admin/rentals.html`, `static/js/pages/admin_rentals.js` |
| B2 | `uploaded_images` (write-only, max 5, validated) on `RentalItemSerializer`, creating `RentalItemImage` rows. Rental form sends multipart with preview; images shown on list/detail/my-rentals. | `rental/serializers.py`, `templates/frontend/rental_form.html`, `static/js/pages/rental_form.js`, `static/js/pages/rental_detail.js`, `static/js/pages/rental_my.js`, `static/js/pages/cards.js` |
| B3 | Product create/update accepts `uploaded_images` and `remove_image_ids`, enforcing the 5-image maximum. Marketplace form supports add/remove with preview. | `marketplace/serializers.py`, `static/js/pages/marketplace_form.js` |
| B4 | New `PasswordResetRequest` model, public throttled `POST /api/forgot-password` (generic response, only stores matching accounts), admin list/handle/set-temporary-password APIs, admin page and sidebar link. `forgot_password.html` wired to the endpoint. | `adminpanel/models.py`, `adminpanel/admin.py`, `adminpanel/views.py`, `adminpanel/urls.py`, `adminpanel/migrations/0001_initial.py`, `templates/frontend/admin/password_resets.html`, `static/js/pages/admin_password_resets.js`, `templates/frontend/base.html`, `templates/frontend/forgot_password.html`, `frontend/views.py`, `frontend/urls.py`, `campuscompanion/settings.py` |
| B5 | `Report` gained optional `resource` and `reported_user` targets; at least one target is required and existence is validated. Report form and history updated; admin reports show a linked target name. `delete_content` soft-deletes product OR resource; `suspend_user` suspends the target owner; missing target returns 400 without resolving; staff cannot be suspended. Added `Restore user` action/API and UI. | `reports/models.py`, `reports/serializers.py`, `reports/views.py`, `adminpanel/views.py`, `adminpanel/urls.py`, `templates/frontend/reports.html`, `static/js/pages/reports.js`, `static/js/pages/reports_history.js`, `static/js/pages/admin_reports.js`, `static/js/pages/admin_students.js` |
| B6 | `GET /api/redemptions` (own requests), redemption history on the Rewards page, deductions/refunds in points history, and `Product.views_count` incremented once per detail request (not for the owner) and shown on the detail page. | `rewards/views.py`, `rewards/urls.py`, `static/js/pages/rewards.js`, `templates/frontend/rewards.html`, `static/js/pages/profile.js`, `marketplace/views.py`, `static/js/pages/marketplace_detail.js` |

## Section C — Existing bugs

| ID | Fix | Files changed |
|---|---|---|
| C1 | Admin products/resources/rentals/reports/students use server-side status filters and pagination controls; pending items remain reachable beyond page 1. | `marketplace/views.py`, `rental/views.py`, `community/views.py`, `reports/views.py` (filter backends), `adminpanel/views.py`, admin templates/JS for products/resources/rentals/reports/students |
| C2 | `GET /api/messages` no longer marks everything read. Only `?with=<id>` marks that thread, after serialising. Inbox unread badges work; `receiver_name` is returned and used when the user only sent messages. | `chat/views.py`, `chat/serializers.py`, `static/js/pages/chat_inbox.js`, `static/js/pages/chat_conversation.js` |
| C3 | `redeem_points` locks the user row, re-checks the locked balance, and uses `F()` updates. `ApproveRedemptionView` locks the redemption and re-checks PENDING inside the transaction, preventing double refunds. | `rewards/services.py`, `adminpanel/views.py` |
| C4 | Contributor level is derived from total points earned (`EARN` history), not current balance; recomputed after refunds. Data migration + `recalculate_levels` command added. | `accounts/models.py`, `rewards/migrations/0003_recalculate_contributor_levels.py`, `core/management/commands/recalculate_levels.py` |
| C5 | Reward names/costs live in a server-side catalogue; `GET /api/reward-options`; client-sent cost is ignored; only catalogue names are accepted. | `rewards/models.py`, `rewards/serializers.py`, `rewards/views.py`, `rewards/urls.py`, `rewards/services.py`, `templates/frontend/rewards.html`, `static/js/pages/rewards.js` |
| C6 | Rejecting a previously APPROVED resource claws back its points (never below zero), logs a negative `RewardHistory` entry, notifies the uploader, and reports "already approved" clearly without re-awarding. | `rewards/services.py`, `adminpanel/views.py`, `static/js/pages/admin_resources.js` |
| C7 | `exam_type` is trimmed/case-insensitively normalised in the model duplicate check and the duplicate-check endpoint; uploads are restricted to the fixed exam-type list. | `community/models.py`, `community/serializers.py`, `community/views.py` |
| C8 | Rental requests validate approved/non-deleted/non-owned items and dates inside the availability window; only the owner can accept/reject/complete with valid transitions; overlap re-checked under lock at accept; rejection notifies the requester; generic PUT/PATCH/DELETE disabled; requester can cancel own PENDING request; PATCH KeyError fixed with instance fallbacks. | `rental/serializers.py`, `rental/views.py` |
| C9 | `AuditLog.ACTION_CHOICES` includes every action written (redemption approval/rejection, report resolution, rental approval/rejection, password-reset actions, reward clawback, etc.) with a migration. | `core/models.py`, `core/migrations/0002_alter_auditlog_action.py` |
| C10 | Registration runs Django password validators and returns friendly per-field errors. | `accounts/serializers.py` |

## Section D — Quality and verification

| ID | Fix | Files changed |
|---|---|---|
| D1 | 47 automated tests covering auth, permissions, rewards, duplicates, rentals, chat, wishlist, reports, admin pagination, forgot-password, logout, product views and frontend smoke tests (including `DEBUG=False`). | `core/tests.py` |
| D2 | `check`, `makemigrations --check`, fresh `migrate`, `test` and `seed_demo_data` all executed successfully — see `TEST_REPORT.md`. | `TEST_REPORT.md`, `README.md`, `.env.example` |
| D3 | Every JS page reviewed for response shape (`results`), field names, error handling; syntax-checked with `node --check`. | `static/js/pages/*.js` |
| D4 | Frontend pages and static assets verified with `DEBUG=False` (WhiteNoise + media serving); no 500s. | `campuscompanion/settings.py` (unchanged except throttle), `TEST_REPORT.md` |

## Other changes

- `seed_demo_data` no longer hardcodes the superuser password. It reads
  `ADMIN_PASSWORD`, a `--password` argument, or generates a random password and
  prints it once.
- `.env.example` documents `ADMIN_PASSWORD`.
- `README.md` updated for new endpoints, tests and seeding.
- New migrations: `adminpanel/0001`, `core/0002`, `marketplace/0002`,
  `rental/0002`, `reports/0002`, `rewards/0002`, `rewards/0003`.
- No `db.sqlite3`, `__pycache__`, `.env`, `media/` or `staticfiles/` are shipped.
