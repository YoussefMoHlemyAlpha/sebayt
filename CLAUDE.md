# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this project is

SEBAYT is a multi-tenant Learning Management System **builder**. The platform itself (the "builder") is what runs in this repo; the LMS instances it creates are the tenants. Every authenticated request is scoped to a single tenant via an `LMS_ID`.

Two distinct user types exist, each with its own JWT secret and middleware:
- **Admins** — LMS staff (instructors, owners, etc.). Bearer token signed with `AUTH_TOKEN_SECRET`. Middleware: `Backend/middleware/auth.js` → sets `req.adminId`.
- **Students** — end consumers of a single tenant. Bearer token signed with `STUDENT_TOKEN_SECRET`. Middleware: `Backend/middleware/studentAuth.js` → sets `req.studentId`, `req.lmsId`. Token payload must include `{ sub: studentMongoId, lmsId: lmsMongoId }`.

Do not conflate the two. The checkout, enrollment, and transaction flows are student-facing; everything under `lms-*`, roles, invitations, gateways, etc. is admin-facing.

## Common commands

### Backend (Node.js / Express)

```bash
cd Backend
npm start            # node ./bin/www — connects MongoDB then listens on PORT (default 3001)
node tests/checkout.test.js   # run the only test suite (Node's built-in assert)
node seedGateways.js          # one-off: seed PaymentGateway docs (e.g. Stripe) into MongoDB
```

There is no `dev`, `lint`, or `test` script in `Backend/package.json` — the project deliberately keeps the backend minimal. Add scripts there if you introduce tooling.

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

## RBAC

Permissions are catalogued in `Backend/config/permissions.js`. The exported `PERMISSIONS` array is the source of truth — add a new permission there before referencing it anywhere else. Keys in current use: `manage_settings`, `manage_courses`, `manage_students`, `manage_instructors`, `manage_assessments`, `manage_payments`, `manage_certificates`, `manage_roles`, `view_analytics`, `manage_enrollments`, `view_transactions`.

Use the exported helpers `resolvePermissions(membership, role)` and `hasPermission(membership, role, key)` rather than re-implementing checks. The "owner" `accountType` bypasses role checks — see `OWNER_ACCOUNT_TYPE` in the same file.

## Payments & monetization

The payment integration uses a **strategy/adapter pattern** rooted in `Backend/services/paymentGateways/baseAdapter.js`. Each gateway adapter implements `charge(amount, currency, metadata)` and `validateCredentials(credentials)`. The `MockAdapter` is the in-process fake used by tests; `StripeAdapter` is the real implementation.

A `PaymentGateway` document is the system-level definition (provider type, adapter name). A `ClientPaymentGateway` document is the per-tenant configuration (encrypted credentials, active flag). These two collections are joined in code by `paymentGateway.Name` — this join key is fragile and a known issue; prefer looking up the gateway doc by ID if you are editing that path.

Gateway credentials are encrypted at rest with **AES-256-GCM** in `Backend/utils/encryption.js` (`encrypt` / `decrypt` / `maskCredentials`). The encryption key is `CREDENTIAL_ENCRYPTION_KEY` in `.env` (must be 32 bytes for AES-256).

Checkout is implemented in `Backend/services/checkoutService.js`. It is a 10-step pipeline (idempotency check → plan resolution → totals → coupon → currency → gateway charge → transactions → enrollments → cache). Idempotency is an in-memory `Map` with a 10-minute TTL scoped to `(studentId, lmsId, idempotencyKey)`; this is per-process, so do not assume it survives a restart or works across multiple backend instances.

The full commerce/payments design (FR-14 through FR-32) lives in `implementation_plan.md`. Read that file before changing anything in `services/checkoutService.js`, `services/commerceService.js`, `services/couponService.js`, `services/enrollmentService.js`, or the related routes.

## Frontend

The frontend is a Next.js 16 App Router app in `frontend/src/app/`. The marketing/landing pages live at the root (`/`, `/login`, `/signin`, `/signup`); the authenticated admin app is under `app/dashboard/`.

The single API client is `frontend/src/lib/api.js`. All backend calls go through the `request` / `authedRequest` helpers there — do not call `fetch` directly from components. Session state is read from `localStorage` under the key `sebayt_admin_session` (object with `{ token, admin }`); the currently selected tenant is tracked under `sebayt_current_lms`. Use the exported `readSession` / `saveSession` / `clearSession` / `isSessionValid` / `readCurrentLmsId` / `saveCurrentLmsId` / `clearCurrentLmsId` helpers — do not touch `localStorage` directly.

API functions in `api.js` are grouped by feature (auth, session, roles, invitations, notifications, payment gateways, monetization plans, coupons, transactions, enrollments, extension requests). Add new endpoints there; do not scatter API calls into components.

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
- `PAYMENT_SANDBOX_MODE` — toggles sandbox vs live behavior in gateway adapters.

Frontend env: `NEXT_PUBLIC_API_URL` — base URL for the API client. Defaults to `http://localhost:3001/api`.

## Known gaps and quirks (do not paper over)

- `Backend/models/course.js` lacks `LMS_ID`. Cross-tenant safety is not enforced at the schema level.
- `PaymentGateway` and `ClientPaymentGateway` are joined by `PaymentGateway.Name` (a string). Fragile; should be by `_id`.
- Backend has no `npm test` / `npm run lint` scripts — tests are run by invoking node directly (`node Backend/tests/checkout.test.js`).
- Idempotency cache in checkout is in-memory and per-process.
- `hasAccess` / `canAccessCourse` logic in `checkoutService.js` is marked TODO — be careful when adding new enrollment/access checks.
- No `.cursor/rules/`, `.cursorrules`, or `.github/copilot-instructions.md` exist.
- `frontend/README.md` is the default Next.js boilerplate and does not describe the project — do not rely on it.

## Reference docs

- `PROJECT_DESIGN_INSTRUCTIONS.md` — the normative rules for the backend (MSC, REST-only, JS style). Treat as authoritative.
- `implementation_plan.md` — design and requirements for FR-14 through FR-32 (commerce and payments). Read before touching the related services.
- `db_design/` — schema documentation; use it to confirm field names and relationships before editing models.
