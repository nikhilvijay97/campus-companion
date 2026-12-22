# Campus Companion — *"Where Students Connect"*
![Django CI](https://github.com/nikhilvijay97/campus-companion/actions/workflows/ci.yml/badge.svg)

A production-quality Django + MySQL backend for a verified-student marketplace,
rental hub, academic resource-sharing community, and reward system.

## Modules

| App | Responsibility |
|---|---|
| `accounts` | Custom User model, Departments/Semesters/Subjects, registration, login (admission no. or email), admin verification |
| `marketplace` | Categories, Products, images, buy/sell approval workflow |
| `rental` | Rental items, requests, overlap prevention |
| `community` | Shared academic resources (question papers/notes), duplicate-paper prevention |
| `rewards` | Reward engine, contributor levels, redemption |
| `chat` | One-to-one messaging with read receipts |
| `wishlist` | Wishlist + price-drop notifications |
| `notifications` | In-app notification feed |
| `reports` | Report fake/spam/duplicate content |
| `adminpanel` | Admin dashboard, approve student/product/rental/resource, password-reset requests |
| `core` | Shared mixins: soft delete, UUID file renaming, audit log |
| `api` | Central URL aggregator mounted at `/api/` |
| `frontend` | Django-template UI (glassmorphism design) that consumes the `/api/` endpoints via vanilla JS — see below |

## Frontend

The `frontend` app (mounted at `/`) is a complete, production-styled UI built with
Django templates + vanilla JS (no React/Vue/Angular/Bootstrap), consuming the
existing REST API via `static/js/api.js` (a small CSRF-aware `fetch` wrapper).
It does not duplicate business logic — every page is a thin shell that calls
`/api/...` for data.

Pages: landing, login, register, forgot password, dashboard, profile (view/edit),
marketplace (browse/search/filter, detail, upload/edit, my listings), rentals
(browse, detail with request/accept/reject/complete flow, upload/edit, my
rentals), community resources (browse by type/department/semester, upload with
a **live duplicate-check** for question papers via `POST /resources/duplicate-check`),
rewards (points, badges, redemption + own redemption history), notifications,
chat (inbox with unread badges + polling conversation view), wishlist, reports
(submit + history), global search, and a full admin panel (dashboard,
student/product/rental/resource approvals, password-reset requests, reward
redemptions, reports management with restore-user support).

Static assets live in `static/css/style.css` (design system) and
`static/js/` (`api.js` + one file per page under `static/js/pages/`).

### Admin endpoints

```
GET  /api/admin/students?status=PENDING|APPROVED|REJECTED&page=N   (paginated)
GET  /api/admin/redemptions?status=PENDING|APPROVED|REJECTED
GET  /api/admin/password-resets?status=PENDING|HANDLED
POST /api/admin/password-resets/{id}   { action: handle|set_temp_password }
POST /api/admin/restore-user           { user_id }          (reactivate a suspended student)
POST /api/approve-rental               { rental_id, action: approve|reject }
POST /api/approve-redemption           { redemption_id, action: approve|reject }  (refunds points on reject)
POST /api/resolve-report               { report_id, action: dismiss|delete_content|suspend_user }
```

Admin product/resource/rental/report lists support server-side status filters
(`approval_status` or `status`) plus normal page-number pagination, so pending
items stay reachable even past the first page.


## Quick start (local / SQLite)

```bash
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # edit as needed; leave MySQL vars blank for SQLite
python manage.py migrate
python manage.py seed_demo_data      # 25+ students, 40+ products, etc.
python manage.py runserver
```

The demo admin account is `admin`. Its password is **never hardcoded**:
`seed_demo_data` reads `ADMIN_PASSWORD` (env var) or `--password`, and if neither
is supplied it generates a random password and prints it **once**:

```bash
ADMIN_PASSWORD='choose-a-strong-one' python manage.py seed_demo_data
# or
python manage.py seed_demo_data --password 'choose-a-strong-one'
```

Demo students: `ADM1001` … `ADM1030` / `Password@123`.

## Tests

```bash
python manage.py test            # 47 end-to-end tests
python manage.py check
python manage.py makemigrations --check --dry-run
```

Tests cover registration/approval/login, object-level permissions, the full
reward flow (earn/level/redeem/approve/reject/refund/clawback), duplicate
question papers, rental request transitions and overlap, chat unread state,
wishlist rules, report resolution, admin pagination filters, forgot-password,
logout without a token, and every frontend page (also with `DEBUG=False`).

## MySQL setup

Set these env vars (see `.env.example`) before running `migrate`:

```
DB_ENGINE=mysql
MYSQL_DATABASE=campuscompanion
MYSQL_USER=...
MYSQL_PASSWORD=...
MYSQL_HOST=...
MYSQL_PORT=3306
```

## Key business rules implemented

- **Soft delete everywhere** (`is_active` / `is_deleted` on Users, Products,
  Rental Items, Shared Resources, Departments, Semesters, Subjects, Categories)
  instead of hard deletes, preserving history for admin investigation/restore.
- **Duplicate Question Paper prevention** — compares Department + Semester +
  Subject + Exam Type + Exam Year against *approved* records only, via
  database fields (never filenames). See `community/models.py` (`is_duplicate_question_paper`)
  and `POST /api/resources/duplicate-check` (returns `409 Conflict`).
- **Reward engine** (`rewards/services.py`) — awards points only after admin
  approval (+50 Question Paper, +80 PDF Notes, +100 Handwritten Notes, +60 Lab
  Record), updates contributor level (Bronze/Silver/Gold/Platinum), writes
  `RewardHistory`, and sends a `Notification`. Contributor level is based on
  **total points ever earned**, so redeeming never lowers it. Rejecting a
  previously approved resource claws back its points (never below zero).
  Redemption costs come from a server-side catalogue (`/api/reward-options`)
  and are never trusted from the client.
- **Rental overlap prevention** — `RentalRequest.clean()` and the serializer
  reject overlapping *accepted* bookings for the same item.
- **Login flow** — students authenticate with Admission Number *or* College
  Email (`accounts/backends.py`); pending/rejected accounts get a friendly
  message instead of a generic auth failure.
- **File validation** — only JPG/JPEG/PNG/WEBP for images, + PDF for resources;
  size caps enforced in `core/validators.py`; all uploads renamed to UUIDs
  (`core/models.py`).
- **Audit log** (`core.AuditLog`) — login/logout, approvals, rejections,
  reward issuance, duplicate rejections; admin-only in Django admin.
- **Role-based access** — `core/permissions.py` (`IsApprovedStudent`,
  `IsOwnerOrReadOnly`, `IsAdminRole`) keeps students out of admin routes.

## API surface (all mounted under `/api/`)

```
POST   /register                     Student registration (Pending until approved)
POST   /login                        Login by Admission Number or Email
POST   /logout
GET    /profile / PATCH /profile

GET    /departments  /semesters  /subjects

GET/POST /products   PUT/PATCH/DELETE /products/{id}
GET/POST /categories

GET/POST /rentals     POST /rental-request
POST     /rental-request/{id}/accept|reject|complete|cancel

GET/POST /resources   POST /upload-resource
POST     /resources/duplicate-check   -> 409 if duplicate

GET  /points          POST /redeem          GET /reward-options   GET /redemptions

GET  /messages?with=<id>   POST /send-message   DELETE /messages/{id}

GET  /wishlist   POST /wishlist/add   DELETE /wishlist/remove

GET  /notifications   POST /notifications {"mark_all_read": true}

POST /reports          (product, resource and/or reported_user target)

POST /forgot-password          (public, throttled, generic response)
GET  /admin/dashboard
GET  /admin/students           GET /admin/redemptions       GET /admin/password-resets
POST /admin/password-resets/{id}   POST /admin/restore-user
POST /approve-student   POST /approve-product   POST /approve-rental   POST /approve-resource
POST /approve-redemption      POST /resolve-report
```

All endpoints (except register/login/category/department/semester/subject
reads) require an authenticated session (or `Authorization: Token <token>`)
from the login response.

## Using the web UI

Visit `/` for the full student-facing site (landing → register/login →
dashboard → marketplace/rentals/community/rewards/chat/etc.) and `/admin-panel/`
(as a staff user) for the admin dashboard. This is separate from Django's
built-in `/admin/` (model admin), which still works as before.

## Demo data

`python manage.py seed_demo_data` creates 30 students, 45 products, 22 rental
items, 32 question papers, 55 notes, 22 notifications, 16 chat messages, 11
reports, and an admin superuser — enough to exercise every module immediately
after deployment.

## Deployment targets

Designed to run unmodified on:
- **Localhost** (SQLite, `DEBUG=True`)
- **PythonAnywhere / Render / Railway** — set the MySQL env vars + `DJANGO_SECRET_KEY`
  + `DJANGO_DEBUG=False` + `DJANGO_ALLOWED_HOSTS`, then
  `python manage.py migrate && python manage.py collectstatic --noinput`
  and run via `gunicorn campuscompanion.wsgi`. `whitenoise` is included for
  static file serving.

No secrets are hardcoded anywhere — settings are read from environment
variables (`os.environ`) in `campuscompanion/settings.py`, and the seeded admin
password comes from `ADMIN_PASSWORD`/`--password` or is randomly generated.
