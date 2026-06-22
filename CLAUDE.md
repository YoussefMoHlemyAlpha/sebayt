# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this project is

SEBAYT is a multi-tenant Learning Management System **builder** — think **"Shopify, but for LMSs."** The platform in this repo lets creators spin up their own LMS; each LMS they create is a **tenant**. Every authenticated request is scoped to a single tenant via an `LMS_ID`.

> [!IMPORTANT]
> **The database design is the north star.** `db_design` (a single file at repo root) is the authoritative schema spec for the whole product — it encodes most of the feature scope and requirements. **Read it before designing or building ANY feature**, and make every new business requirement *fit* the existing schema rather than inventing parallel structures. When a request seems not to fit, surface that tension explicitly instead of working around the schema silently. Treat it as the source of truth that models must conform to. See [Reference docs](#reference-docs).

### The three applications (repo topology)

This is a monorepo with three deployables. Know which one you are touching:

| Directory | What it is | Audience |
|---|---|---|
| `Backend/` | The **platform API** — one Node/Express + MongoDB backend handling ALL operations for every tenant. | Both admins and students (separate auth, see below). |
| `frontend/` | The **platform admin console** (Next.js). This is the app **LMS creators** use to build and control their LMSs (courses, payments, team, settings…). | LMS creators / admins. |
| `client-frontend/` | The **tenant storefront** (Next.js) — the public-facing site rendered for each created LMS, where that LMS's **students** browse, enroll, and learn. **Currently an empty/planned directory** — scaffold it here when starting student-facing UI work. | End students of each tenant. |

### Two user types (each with its own JWT secret + middleware)
- **Admins** — LMS staff (creators, instructors, owners, etc.). Bearer token signed with `AUTH_TOKEN_SECRET`. Middleware: `Backend/middleware/auth.js` → sets `req.adminId`. Served by `frontend/`.
- **Students** — end consumers of a single tenant. Bearer token signed with `STUDENT_TOKEN_SECRET`. Middleware: `Backend/middleware/studentAuth.js` → sets `req.studentId`, `req.lmsId`. Token payload must include `{ sub: studentMongoId, lmsId: lmsMongoId }`. Served by `client-frontend/`.

Do not conflate the two. The checkout, enrollment, transaction, and `/api/lms/:domain/*` flows are student-facing; everything under `lms-*`, roles, invitations, gateways, etc. is admin-facing.

## Common commands

### Backend (Node.js / Express)

```bash
cd Backend
npm start            # node ./bin/www — connects MongoDB then listens on PORT (default 3001)
node tests/checkout.test.js   # run the only test suite (Node's built-in assert)
npm run seed         # run prerequisite seeders (idempotent) — see seeders/
npm run db:reset     # DROP the whole database, then re-seed (fresh start)
```

There is no `dev`, `lint`, or `test` script in `Backend/package.json` — the project deliberately keeps the backend minimal. Add scripts there if you introduce tooling.

**Seeders** live in `Backend/seeders/`. `seeders/index.js` is the ordered runner (pass `--flush` to drop the DB first); add new prerequisite seeders to its `seeders` array. Each seeder is a `*.seeder.js` module exporting an idempotent seed function (e.g. `paymentGateways.seeder.js`). The PaymentGateway catalog is a prerequisite — seed it before configuring any tenant gateway.

### Frontend (Next.js 16, App Router)

```bash
cd frontend
npm run dev          # next dev
npm run build        # next build
npm run start        # next start (after build)
npm run lint         # eslint
```

The frontend's `README.md` is the default Next.js boilerplate — it does not describe the project.

## Architecture (Backend)

The backend follows **MSC** (Model–Service–Controller), not MVC, and is **REST-only** with no view layer. All responses are JSON, with the standard envelope `{ success, message, data? }` (errors also include `error` in dev). The rules are defined in `PROJECT_DESIGN_INSTRUCTIONS.md` and are normative.

Request flow: `routes/<module>.js` → `services/<module>Service.js` → `models/<module>.js` → MongoDB.

Layer responsibilities:
- **routes/** — thin HTTP handlers. Define endpoints, call services, return JSON. **No business logic, no direct DB calls.**
- **services/** — business logic and validation. Calls exported model functions; does not define schemas.
- **models/** — Mongoose schema + model + exported DB helper functions. Reusable and decoupled from services/routes.

`Backend/app.js` is the Express app: CORS (origin from `CLIENT_ORIGIN` or `*`), JSON + urlencoded parsing, mounts `/api` from `routes/index.js`, central error handler. `Backend/bin/www` is the entrypoint that connects MongoDB before listening and exits on connection failure.

`Backend/routes/index.js` mounts every sub-router under `/api`. The route files are organized one-per-module (see `Backend/routes/` for the full list — admins, students, instructors, courses, bundles, categories, quizzes, questions, quizSubmissions, certificateTemplates, issuedCertificates, learningOutcomes, lmsConfigurations, lmsRoles, invitations, notifications, paymentGateways, clientPaymentGateways, monetizationPlans, coupons, enrollments, extensionRequests, studentTransactions, checkout).

## Multi-tenancy

Most Mongoose collections carry an `LMS_ID` field (indexed) and every admin-side query filters by it. Student requests get `lmsId` from the JWT, so no client-trust of the LMS scope is needed on student routes. **Documented gap:** the `course` model does not currently carry `LMS_ID`. Treat any cross-tenant assumption as a bug until that is fixed; do not extend the pattern further.

### Tenant addressing (subdomains & custom domains)

When a creator makes an LMS, they choose a **unique subdomain** off the platform's domain — that subdomain becomes their LMS's URL (e.g. `myschool.<platform-domain>`). Later they may also point a **custom domain** at the same LMS, served alongside the subdomain.

Current implementation (Feature 11 — Decisions 47–49):
- `lmsConfiguration` carries a permanent canonical **`subdomain`** (unique, lowercased) + **`customDomains[]`** (each `{ domain, status: pending|verified|failed, verificationToken, … }`) + **`previousSubdomains[]`** (`{ subdomain, expiresAt }`, redirect grace). (`LMS_Domain` was renamed to `subdomain` — `seeders/migrateDomains.seeder.js` backfills legacy rows.)
- Student-facing endpoints are domain-scoped under `/api/lms/:domain/*` (`Backend/routes/studentPortal.js`). Resolution goes through `resolveLmsByDomain` → `findLmsConfigurationByDomain` → **`resolveDomainMatch(host)`** (`Backend/models/lmsConfiguration.js`), which matches the subdomain, a **verified** custom domain, or an **in-grace previous subdomain**, returning `{ lms, via }`.
- **Domain management** is `Backend/services/domainService.js` → routes on `/api/lms-configurations` (`subdomain-available`, `:lmsId/domains`, `:lmsId/subdomain`, `:lmsId/custom-domains[/verify]`), all gated by `manage_settings`. Subdomain validation/reserved-list live in `adminService` (`isValidSubdomain`, `RESERVED_SUBDOMAINS`). Custom-domain DNS verification uses Node `dns` (TXT token), bypassed by `DOMAIN_VERIFY_SANDBOX=true` in dev. Admin UI: `CreateLmsWizard` (live availability) + Settings → `DomainsManager.jsx`. Storefront redirects in-grace old subdomains to canonical (`client-frontend/src/app/page.js`, via `resolvedVia`/`canonicalSubdomain` on the public profile).

> [!NOTE]
> **SSL / certificate provisioning (Caddy) is deliberately deferred** — do not build the Caddy/automatic-HTTPS setup yet, but design domain handling so it can be added later. **For now, use `localhost` as the platform domain and create per-tenant subdomains off it for local testing** (e.g. `myschool.localhost`). Don't hardcode a production domain or assume HTTPS in tenant-resolution code paths.

## Students & dynamic registration

- **Dynamic registration fields.** The student sign-up form is generated from the LMS's `regestiration_settings` (per the `db_design` LMS schema). Admins edit them at `frontend/.../dashboard/registration/` via `GET|PUT /api/lms-configurations/:lmsId/registration-settings` (`lmsService.getRegistrationSettings` / `updateRegistrationSettings`, gated by `manage_settings`). Field types: `text`, `number`, `checkbox`, `fileupload`.
- **Validation** for every field type lives in `Backend/utils/registrationValidator.js` (`validateSubmission` → `{ valid, errors: [{ field, messages[] }] }`), enforced on `POST /api/lms/:domain/register` and on admin create/update. `maxFiles`/`maxFileSize` for file fields live inside the field's `validation` object. The storefront mirrors these rules client-side in `client-frontend/src/lib/fieldValidation.js` for instant feedback (backend stays source of truth).
- **Admin student management** is `Backend/services/adminStudentService.js` → `routes/students.js` (`/api/students`, gated by `manage_students`): list/get/create/update, `PATCH /:id/status` (suspend/activate), and `DELETE /:id` (full delete — cascades to enrollments + quiz submissions, keeps `studentTransaction`). UI: `frontend/.../dashboard/students/`.
- `Student.status` is `'active' | 'suspended'`; suspended students are blocked at `loginStudent` (403).
- **Student file uploads** for registration file fields: `POST /api/lms/:domain/uploads` (public, images + PDF only, 25 MB cap — `handleStudentUpload` in `utils/upload.js`) returns `{ url, name, size, mimetype }` which the signup form sends back as the field value.

## Learning loop (course player, quizzes, certificates)

The student learning experience is served from `Backend/services/learningService.js` + `certificateIssuanceService.js` + `courseAccessService.js`, exposed as student-authed routes under `/api/lms/:domain/*` (in `routes/studentPortal.js`) and consumed by the `client-frontend` pages `/learn`, `/learn/[courseId]`, `/certificates`.

- **Access resolution** — `courseAccessService.canAccessCourse(lmsId, studentId, courseId)` / `listAccessibleCourses` resolve active enrollments (`Expires_At` null or future): `Course`→exact, `Bundle`→`bundle.Courses`, `Category`→`course.Category_ID`, `Platform`→all. This is the helper the old `checkoutService` TODO asked for.
- **Progress** — `Backend/models/courseProgress.js` (a new collection, **not in `db_design`** — required by FR-07/FR-22): one doc per `(LMS_ID, Student_ID, course_id)` with per-section status/percent. `GET /courses/:id/learn` returns sections with computed **lock state** (FR-07 `Section_Prerequisites` + `Precentage_Of_Completion`); `POST /courses/:id/sections/:index/progress` records Video/Content completion.
- **Quizzes** — taken in course context: `POST …/quiz/start` (snapshots question ids, returns questions WITHOUT answers) and `…/quiz/submit` (FR-13 rejects foreign question ids). **MCQ auto-graded** (`correctAnswer` = option index); **Essay stored as `pending`** placeholder (no AI yet — `quizSubmission.question_answers[].pending`). Returns per-learning-outcome breakdown (FR-12). Quiz pass mark is the optional `quizModel.pass_percentage` (also not in `db_design`).
- **Learning outcomes** — a **standardized, platform-wide** set (the six levels of Bloom's taxonomy), NOT created per-tenant. Seeded by `seeders/learningOutcomes.seeder.js` (idempotent, upsert by `slug`) and **read-only** for admins: `GET /api/learning-outcomes[/:id]` only — no create/update/delete. The model (`learningOutcomeModel.js`) has no `LMS_ID` (re-aligns with `db_design` Listing 16; `slug`+`level` are deliberate extensions). Questions reference one via `LearningOutcomeId`; the admin quizzes UI shows them as a read-only reference tab.
- **Certificates** — on 100% completion, `certificateIssuanceService.issueIfEligible` renders the course's `Certificate_Template_ID` to a real PDF via `Backend/utils/certificatePdf.js` (**pdf-lib**), writes it to `/uploads`, and creates an `IssuedCertificate`. Students fetch `GET /me/certificates`; admins `GET /api/issued-certificates?lmsId=` (`manage_certificates`).
- **Bundles** — now have full admin CRUD: `bundleService.js` → `routes/bundles.js` (`manage_courses`), UI at `frontend/.../dashboard/bundles/`.

## RBAC

Permissions are catalogued in `Backend/config/permissions.js`. The exported `PERMISSIONS` array is the source of truth — add a new permission there before referencing it anywhere else. Keys in current use: `manage_settings`, `manage_courses`, `manage_students`, `manage_instructors`, `manage_assessments`, `manage_payments`, `manage_certificates`, `manage_roles`, `view_analytics`, `manage_enrollments`, `view_transactions`.

Use the exported helpers `resolvePermissions(membership, role)` and `hasPermission(membership, role, key)` rather than re-implementing checks. The "owner" `accountType` bypasses role checks — see `OWNER_ACCOUNT_TYPE` in the same file.

## Payments & monetization

The payment integration uses a **strategy/adapter pattern** rooted in `Backend/services/paymentGateways/baseAdapter.js`. Each gateway adapter implements `charge(amount, currency, metadata)` and `validateCredentials(credentials)`. The `MockAdapter` is the in-process fake used by tests; `StripeAdapter` is the real implementation.

A `PaymentGateway` document is the system-level definition (provider type, adapter name). A `ClientPaymentGateway` document is the per-tenant configuration (encrypted credentials, active flag). They are joined by `clientPaymentGateway.PaymentGateway_ID` → `paymentGateway._id` (Decision 40; the old fragile `PaymentGateway.Name` join was replaced — `GatewayType` is kept only as a denormalized name for adapter selection + display). Checkout resolves the gateway by the client gateway's `_id` via `paymentGatewayService.resolveActiveGateway` and builds the adapter with `getAdapterForClientGateway`. The `backfillGatewayIds.seeder.js` backfills `PaymentGateway_ID` on legacy rows.

Gateway credentials are encrypted at rest with **AES-256-GCM** in `Backend/utils/encryption.js` (`encrypt` / `decrypt` / `maskCredentials`). The encryption key is `CREDENTIAL_ENCRYPTION_KEY` in `.env` (must be 32 bytes for AES-256).

Checkout is implemented in `Backend/services/checkoutService.js`. It is a 10-step pipeline (idempotency check → plan resolution → totals → coupon → currency → gateway charge → transactions → enrollments → cache). Idempotency is an in-memory `Map` with a 10-minute TTL scoped to `(studentId, lmsId, idempotencyKey)`; this is per-process, so do not assume it survives a restart or works across multiple backend instances.

The full commerce/payments design (FR-14 through FR-32) lives in `implementation_plan.md`. Read that file before changing anything in `services/checkoutService.js`, `services/commerceService.js`, `services/couponService.js`, `services/enrollmentService.js`, or the related routes.

## Notifications (Feature 9 — Decisions 41–43)

Two-audience in-app notification system (email deferred but the model is channel-ready). The `notification` model (`Backend/models/notification.js`) is **audience-aware**: one doc targets either an admin (`audience: 'admin'`, `recipientAdminId`) or a student (`audience: 'student'`, `recipientStudentId`), with `LMS_ID` scope, `channel` (`in_app`|`email`), `type` (the Decision 42 event enum), `read`/`readAt`. **It is intentionally not in `db_design`** — a deliberate extension like `courseProgress`/`cart`.

- **Emit** via `Backend/services/notificationService.js`: `notify` (one admin), `notifyAdmins(lmsId, …)` (fan-out to all LMS admins, best-effort), `notifyStudent` / `tryNotifyStudent` (best-effort). **Always emit from the service that owns the action** (already wired: checkout receipt + payment-failed, refund, extension request + review, manual enrollment, essay grade/override, certificate issue/revoke, role change, sale, invitations/ownership). Emitters are best-effort — a notification failure must never roll back the action.
- **Read/manage**: admin endpoints in `routes/notifications.js` (`GET /`, `GET /unread-count`, `POST /:id/read`, `POST /read-all`, `DELETE /:id`); student endpoints under `/api/lms/:domain/me/notifications*` in `routes/studentPortal.js`. Each notification carries `data.link` for deep-linking.
- **Time-based events** (access expiring/expired) come from `services/accessExpiryService.js` (`runExpiryNotifications`, one-nudge-per-state dedupe), run via `npm run notify:expiry` (`scripts/notifyExpiringAccess.js`). **Wiring it to a scheduler/cron is deferred** (matches the SSL/Caddy-deferred stance) — it is idempotent, so re-running is safe.
- **UI**: admin `frontend/src/components/dashboard/NotificationBell.jsx` (badge, mark-all-read, dismiss, deep-links); student `client-frontend/src/components/StudentNotificationBell.jsx` (themed `.site-notif-*`, in the storefront header). Tests: `Backend/tests/notifications.test.js`.

## Media Library & protected content (Feature 10 — Decisions 44–46)

Course media (Video/Content) and certificate PDFs are **protected**: never served from the public `/uploads` static path, only through an **access-checked, short-lived signed-URL** route.

- **Storage abstraction** — `Backend/utils/storage.js` (Decision 45 hedge). `PUBLIC_DIR` (= `Backend/uploads`, still `express.static`) for public assets (thumbnails, storefront images, registration uploads, cert-template backgrounds); non-static `PROTECTED_DIR` (= `Backend/storage/protected`) for course media + cert PDFs. Use its `saveProtectedUpload` / `writeProtected` / `moveToProtected` / `openProtectedStream` / `statProtected` / `removeProtected` / `contentTypeFor` — **do not** write protected files to `/uploads` or read them with `fs` directly. It's the seam for a future S3 swap. A stored `File_URL`/`file_url` now holds a bare **key** (filename) for new/migrated rows; delivery falls back to `/uploads` for un-migrated legacy keys.
- **Signed URLs** — `Backend/utils/signedContentUrl.js`: `signContentUrl(kind, id, ttl?)` / `verifyContentSignature(...)`, `kind ∈ {media, certificate}`, HMAC-SHA256 keyed by `CONTENT_URL_SECRET` (falls back to `AUTH_TOKEN_SECRET`). **Only mint a signed URL after an access check** (the issuer is the grant; the delivery route does not re-check enrollment).
- **Delivery** — `GET /api/content/:kind/:id?exp=&sig=` (`routes/content.js` → `services/contentDeliveryService.js`): signature-verified (no JWT, so `<video>`/`<iframe>` load it), streams with HTTP **Range** for seeking. Issue points: `learningService.resolveSectionResource` (after the course access/lock gate) + its refresh endpoint `GET /api/lms/:domain/courses/:courseId/sections/:sectionId/content-url`; admin `GET /api/mediafiles/:id/preview-url`; `certificateIssuanceService.serializeIssued`.
- **Delete guard (D46)** — `mediaFileService.deleteMediaFileForLms` rejects (409 + `usage`) when any `course.Sections.Resource_ID` references the media (`findCoursesReferencingResource`), else deletes + `removeProtected`. The 409 `usage` array is surfaced by the central error handler (alongside `checks`).
- **Migration** — `seeders/migrateProtectedMedia.seeder.js` (in the seed runner) moves legacy `/uploads` media + cert PDFs into protected storage; idempotent.

## Frontend

The frontend is a Next.js 16 App Router app in `frontend/src/app/`. The marketing/landing pages live at the root (`/`, `/login`, `/signin`, `/signup`); the authenticated admin app is under `app/dashboard/`.

The single API client is `frontend/src/lib/api.js`. All backend calls go through the `request` / `authedRequest` helpers there — do not call `fetch` directly from components. Session state is read from `localStorage` under the key `sebayt_admin_session` (object with `{ token, admin }`); the currently selected tenant is tracked under `sebayt_current_lms`. Use the exported `readSession` / `saveSession` / `clearSession` / `isSessionValid` / `readCurrentLmsId` / `saveCurrentLmsId` / `clearCurrentLmsId` helpers — do not touch `localStorage` directly.

API functions in `api.js` are grouped by feature (auth, session, roles, invitations, notifications, payment gateways, monetization plans, coupons, transactions, enrollments, extension requests). Add new endpoints there; do not scatter API calls into components.

## Client-frontend storefront theming (admin-controlled) — MANDATORY

The `client-frontend/` storefront's **entire appearance is controlled by LMS Admins**, not by the developer. Each tenant has a website configuration (theme + content + sections) stored in `lmsConfiguration.Meta_Data.website`, edited from the admin console (`frontend/src/app/dashboard/settings/`), defaulted in `Backend/config/websiteDefaults.js`, and served to the storefront (defaults merged) by `getPublicLmsProfile` as `lms.metaData.website`. The page applies it via `getThemeStyle(theme)` → `--site-*` CSS custom properties on the `.website-shell` root, and all visuals are `.site-*` classes in `client-frontend/src/app/globals.css` that read those tokens.

**Every component or edit in `client-frontend/` MUST follow the admin-controlled theme. Do not generate any component that does not conform to it.** Concretely:

- Render inside the themed shell (`.website-shell`, which exposes the `--site-*` tokens). Style only with the existing `.site-*` classes, or add new classes in `globals.css` that consume the tokens: `--site-primary`, `--site-primary-hover`, `--site-primary-soft`, `--site-accent`, `--site-on-primary`/`--site-on-accent`, `--site-surface`, `--site-surface-muted`, `--site-page`, `--site-text`, `--site-text-muted`, `--site-border`, `--site-button-radius`, `--site-card-radius`, `--site-card-shadow`, `--site-heading-font`, `--site-body-font`.
- **Never hardcode** brand colors, fonts, radii, or shadows (no fixed hex/rgb, no inline font families, no Tailwind color/utility that bypasses the tokens). If a style can't be expressed through the tokens, extend the theme system (add the option to `websiteDefaults.js` + the admin editor + `getThemeStyle`) — don't bake it into the component.
- Respect `theme.backgroundMode` (light/dark/auto), `buttonStyle`, `cardStyle`, and heading/body fonts — they flow through the tokens automatically; don't override them per component.
- Take all copy, branding (logo/favicon/hero), and section visibility from the admin config (`website.content`, `website.sections`) and the LMS profile — never invent fixed text/branding that bypasses admin control.
- New page sections must be wired through the section system: add an `id` to `WEBSITE_SECTION_IDS`, register it in the `sectionComponents` map, gate it on `sections[].enabled`, and read its text from `website.content` (extending `websiteDefaults.js` + the admin editor for any new fields) so admins can toggle and edit it.
- The only non-tenant surfaces exempt from the shell are status/utility pages (`.status-page`); everything a visitor sees for a tenant goes through the themed shell.

## Code style

From `PROJECT_DESIGN_INSTRUCTIONS.md`:
- `const` by default, `let` only when reassignment is needed, never `var`.
- Functional style. Keep files module-focused and readable.
- Avoid unnecessary abstraction; do not introduce layers without a clear purpose.
- Keep route / service / model responsibilities strictly separate.

These rules are normative for the backend. The frontend uses standard Next.js / React conventions plus `eslint.config.mjs`.

## Environment variables

Backend `.env` keys in use:
- `MONGODB_URI` — connection string. Falls back to `mongodb://127.0.0.1:27017/sebayt`.
- `PORT` — backend port (default `3001`).
- `CLIENT_ORIGIN` — allowed CORS origin (default `*`).
- `AUTH_TOKEN_SECRET` — JWT secret for admin tokens.
- `STUDENT_TOKEN_SECRET` — JWT secret for student tokens.
- `CREDENTIAL_ENCRYPTION_KEY` — 32-byte AES-256 key for gateway credentials.
- `CONTENT_URL_SECRET` — HMAC key for signing protected-content delivery URLs (Feature 10, Decision 44). Falls back to `AUTH_TOKEN_SECRET` if unset.
- `DOMAIN_VERIFY_SANDBOX` — when `true`, custom-domain verification auto-passes without a real DNS lookup (Feature 11, Decision 49 — for local/dev where real DNS records can't be set).
- `STOREFRONT_BASE_DOMAIN` — also reused as the platform base domain for building a tenant's canonical `{subdomain}.{base}` host in `domainService`.
- `PAYMENT_SANDBOX_MODE` — toggles sandbox vs live behavior in gateway adapters.
- `STOREFRONT_PROTOCOL` / `STOREFRONT_BASE_DOMAIN` — used to build the public certificate verification URL printed/QR-encoded on issued certificates (`{protocol}://{LMS_Domain}.{base}/verify/{serial}`). Default `http` + `localhost:3000`. Keep non-HTTPS-assuming per the SSL-deferred guidance.

Frontend env:
- `NEXT_PUBLIC_API_URL` — base URL for the API client. Defaults to `http://localhost:3001/api`.
- `NEXT_PUBLIC_LMS_BASE_DOMAIN` — the platform base domain tenant subdomains hang off (admin console). Defaults to `localhost`. In the LMS-creation wizard the creator types only the subdomain **label**; this is shown as the `.{base}` suffix and the label alone is stored as `subdomain`. The `client-frontend` storefront uses the same variable to split the request host into a tenant.

## Known gaps and quirks (do not paper over)

- `Backend/models/course.js` lacks `LMS_ID`. Cross-tenant safety is not enforced at the schema level.
- `PaymentGateway` ↔ `ClientPaymentGateway` are now joined by `_id` (`ClientPaymentGateway.PaymentGateway_ID`) — the old `PaymentGateway.Name` string join was fixed in Feature 8 (Decision 40). `GatewayType` (name) is retained only as a denormalized adapter/display key.
- Backend has no `npm test` / `npm run lint` scripts — tests are run by invoking node directly (`node Backend/tests/checkout.test.js`).
- Idempotency cache in checkout is in-memory and per-process.
- Course access resolution now lives in `services/courseAccessService.js` (`canAccessCourse`); the old `checkoutService.js` TODO is resolved. Checkout still does not explode Bundle/Category purchases into per-course enrollment rows — access is resolved at read time instead.
- Essay quiz grading is a placeholder (`pending`); only MCQ is auto-graded. Subscription/recurring billing and real Stripe charges are still TODO.
- No `.cursor/rules/`, `.cursorrules`, or `.github/copilot-instructions.md` exist.
- `frontend/README.md` is the default Next.js boilerplate and does not describe the project — do not rely on it.
- `client-frontend/` is an **empty placeholder** — the tenant/student storefront has not been scaffolded yet. Don't assume code exists there.
- Tenant addressing now uses `subdomain` + verified `customDomains[]` + in-grace `previousSubdomains[]` (Feature 11); **SSL/Caddy provisioning is still deferred** (slots in at custom-domain verification success) — see [Multi-tenancy → Tenant addressing](#tenant-addressing-subdomains--custom-domains).

## Reference docs

- `db_design` — **the north star.** A single root-level file holding the authoritative schema spec for the entire product (LMS config & registration fields, roles, admins, students, transactions, content/courses/bundles/categories/instructors, assessments, certification, monetization/coupons/enrollments). It is a raw spec (pasted from the project's design document, so formatting is rough). **Read it before designing or editing any feature or model**, confirm field names and relationships against it, and make new requirements fit it. Flag — don't silently diverge from — anything that doesn't fit.
- `PROJECT_DESIGN_INSTRUCTIONS.md` — the normative rules for the backend (MSC, REST-only, JS style). Treat as authoritative.
- `implementation_plan.md` — design and requirements for FR-14 through FR-32 (commerce and payments). Read before touching the related services.
- `student-api-docs/` — endpoint documentation for the student-facing (`/api/lms/:domain/*`) portal — useful when building `client-frontend/`.
