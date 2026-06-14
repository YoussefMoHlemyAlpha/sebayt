# Commerce & Payment Module — Implementation Plan

## Pre-Implementation Research Findings

### 1. Extension Request Model → **NOT FOUND** — will create new
No model containing "ExtensionRequest" or "AccessExtension" exists anywhere in the workspace. A new `extensionRequest.js` model will be created.

### 2. RBAC/Permission-Checking Middleware → **FOUND**
- [accessService.js](file:///d:/sebayt/Backend/services/accessService.js) exports `requirePermission(adminId, lmsId, permissionKey)` and `getMembershipContext(adminId, lmsId)`.
- [permissions.js](file:///d:/sebayt/Backend/config/permissions.js) defines the `PERMISSIONS` catalog. Existing keys: `manage_settings`, `manage_courses`, `manage_students`, `manage_instructors`, `manage_assessments`, `manage_payments`, `manage_certificates`, `manage_roles`, `view_analytics`.
- Permission `manage_payments` already exists and covers "Configure payment gateways and monetization plans." We will reuse it for monetization plan CRUD, coupon management, gateway config, and extension-request review.
- New keys needed: `manage_enrollments` (for manual enrollment + extension review) and `view_transactions` (for transaction logs/analytics).

### 3. Student-Session Auth Middleware → **NOT FOUND**
No student-facing JWT auth middleware exists. The current [auth.js](file:///d:/sebayt/Backend/middleware/auth.js) only handles admin tokens. A new `requireStudentAuth` middleware will be created to decode student JWTs and set `req.studentId` + `req.lmsId`.

### 4. Price Convention → **Decimals**
`monetizationPlan.price` is `Number` with no integer-cent conversion anywhere. No seed data with prices exists. The schema is bare (`price: Number`). **Convention: decimal numbers** (e.g., 49.99). Intermediate calculations will NOT be rounded; only the final `amountSpent` is rounded to 2 decimal places.

### 5. hasAccess / canAccessCourse Helper → **NOT FOUND**
No access-resolution helper exists. A TODO comment will be left describing the gap for Bundle/Category/Platform → individual Course access resolution.

### 6. Encryption Utility → **NOT FOUND**
No existing encryption helper. Will create `Backend/utils/encryption.js` using Node.js built-in `crypto` (AES-256-GCM) with key from `process.env.CREDENTIAL_ENCRYPTION_KEY`.

### 7. Gateway Matching Convention
`clientPaymentGateway.GatewayType` (String) is matched against `paymentGateway.Name` (String) — exact string match. No slug/ID field exists on `paymentGateway`. This works but is fragile to typos/casing.

> [!WARNING]
> **Inconsistency Risk**: `paymentGateway.Name` serves as both the display name and the join key. If an admin renames a gateway in seed data, all existing `clientPaymentGateway` records break. Recommend adding a `slug` field to `paymentGateway` in a future task.

---

## User Review Required

> [!IMPORTANT]
> **Schema Change — Enrollment Index**: `enrollmentSchema` currently has NO `LMS_ID` index. I will add `.index({ LMS_ID: 1 })` to [enrollment.js](file:///d:/sebayt/Backend/models/enrollment.js) for consistency with all other tenant-scoped collections.

> [!IMPORTANT]  
> **New Schema Created — ExtensionRequest**: No existing extension request model was found. I will create `Backend/models/extensionRequest.js` with fields: `LMS_ID`, `Student_ID`, `Enrollment_ID`, `message`, `status` (PENDING/APPROVED/DISAPPROVED), `adminResponseNote`, `newExpiresAt`.

> [!WARNING]
> **New Student Auth Middleware**: No student-facing session middleware exists. I will create `Backend/middleware/studentAuth.js` using the same JWT pattern as admin auth but resolving `Student_ID` + `LMS_ID` from the student's token. This requires that student sign-in (outside this task's scope) issues JWTs containing `{ sub: studentId, lmsId }`. If student auth works differently, please flag now.

> [!IMPORTANT]
> **New Permission Keys**: Adding `manage_enrollments` and `view_transactions` to the permissions catalog in [permissions.js](file:///d:/sebayt/Backend/config/permissions.js). Existing roles will NOT automatically receive these new permissions — admins must update role permissions after deployment.

> [!IMPORTANT]
> **Course Ownership Inconsistency (flagged, NOT actioned)**: `courseSchema` has NO `LMS_ID` field. Tenant ownership verification requires `Course.Category_ID → Category.LMS_ID` join. This is an inconsistency vs. every other tenant-scoped collection. **Recommendation**: In a separate follow-up task, add a denormalized `LMS_ID` field + index directly to `courseSchema` with a backfill migration.

---

## Open Questions

> [!IMPORTANT]
> **Q1 — Student JWT payload**: I'm assuming student JWTs contain `{ sub: studentMongoId, lmsId: lmsMongoId }`. Does this match your planned student auth flow? If the student token has a different shape, I need to adjust the middleware.

> [!IMPORTANT]
> **Q2 — Permission granularity**: The spec calls for permission strings for each new operation. I'm reusing `manage_payments` for monetization plans, coupons, and gateway config (since its existing description covers those). For manual enrollment + extension review I'm adding `manage_enrollments`, and for transaction logs I'm adding `view_transactions`. Is this grouping acceptable, or do you want finer-grained keys (e.g., separate `manage_monetization_plans`, `manage_coupons`)?

> [!IMPORTANT]
> **Q3 — `Coupon_ID` and `DiscountApplied` on studentTransaction**: The existing schema has these fields. For cart items where no coupon is applied, should they be set to `null`/`0`, or omitted entirely? I'll default to `null`/`0`.

---

## Requirements Matrix

| Requirement | Schema Fields Involved | Responsible Service → Route |
|---|---|---|
| **FR-14** Monetization Plans | `monetizationPlan.{LMS_ID, asset_type, asset_id, monetization_type, price, default_policy}` | `commerceService.js` → `monetizationPlans.js` |
| **FR-15** Access Policies | `monetizationPlan.default_policy.{type, duration_days, fixed_end_date}`, `enrollment.{Expires_At, Date_Of_Enrollment}` | `commerceService.js` (resolveExpiresAt helper) |
| **FR-16** Extension Requests | `extensionRequest.{LMS_ID, Student_ID, Enrollment_ID, message, status, adminResponseNote, newExpiresAt}`, `enrollment.{Expires_At, Monetization_Plan_ID}`, `monetizationPlan.default_policy.allow_extension_request` | `extensionRequestService.js` → `extensionRequests.js` |
| **FR-17** Coupon System | `coupon.{LMS_ID, coupon_name, coupon_type, discount_Value, Monetization_plans_IDs, Minimum_Activation}` | `couponService.js` → `coupons.js` |
| **FR-18** Cart & Checkout | `studentTransaction.{LMS_ID, Student_ID, monetizationPlanID, amountSpent, Currency, GatewayType, GatewayTransactionID, DateandTime, Coupon_ID, DiscountApplied}`, `enrollment.*`, `monetizationPlan.*`, `coupon.*`, `lmsConfiguration.Currency`, `clientPaymentGateway.*` | `checkoutService.js` → `checkout.js` |
| **FR-19** Manual Enrollment | `enrollment.{LMS_ID, Student_ID, Date_Of_Enrollment, Monetization_Plan_ID=null, asset_type, asset_id, Expires_At}` | `enrollmentService.js` → `enrollments.js` |
| **FR-31** Payment Gateways | `paymentGateway.{Name, Logo, Required_Fields}`, `clientPaymentGateway.{LMS_ID, GatewayType, isActive, credentials}` | `paymentGatewayService.js` → `clientPaymentGateways.js` + `paymentGateways.js` |
| **FR-32** Transaction Logs | `studentTransaction.*` (read), `monetizationPlan.{asset_type, asset_id}`, `course.Title`, `bundle.Bundle_name`, `category.Category_Name` | `transactionService.js` → `studentTransactions.js` |
| **Op 8.9.5.1** Define Plan | Same as FR-14 + asset ownership verification via `category.{LMS_ID}`, `bundle.{LMS_ID}`, `course.Category_ID → category.LMS_ID` | `commerceService.js` |
| **Op 8.9.5.2** Create Coupon | Same as FR-17 + validate `coupon_name` has no spaces, `Monetization_plans_IDs` all belong to same LMS | `couponService.js` |
| **Op 8.9.5.3** Configure Gateway | Same as FR-31 + AES-256-GCM encryption for `credentials`, validation call, masked retrieval | `paymentGatewayService.js` |

---

## Proposed Changes

### Schema Layer (Models)

#### [MODIFY] [enrollment.js](file:///d:/sebayt/Backend/models/enrollment.js)
- Add `.index({ LMS_ID: 1 })` after schema definition.
- Add exported CRUD functions (create, find by student+LMS, find by ID).

#### [NEW] [extensionRequest.js](file:///d:/sebayt/Backend/models/extensionRequest.js)
- New schema: `LMS_ID`, `Student_ID`, `Enrollment_ID` (ref Enrollment), `message`, `status` (enum: PENDING/APPROVED/DISAPPROVED, default PENDING), `adminResponseNote`, `newExpiresAt`.
- `.index({ LMS_ID: 1 })`, timestamps.
- Exported CRUD functions.

#### [MODIFY] [monetizationPlan.js](file:///d:/sebayt/Backend/models/monetizationPlan.js)
- Add exported CRUD functions (create, findByLms, findById, findByIds).

#### [MODIFY] [coupon.js](file:///d:/sebayt/Backend/models/coupon.js)
- Add exported CRUD functions (create, findByLms, findById, findByName).

#### [MODIFY] [clientPaymentGateway.js](file:///d:/sebayt/Backend/models/clientPaymentGateway.js)
- Add exported CRUD functions (create, findByLms, findByLmsAndType, update).

#### [MODIFY] [paymentGateway.js](file:///d:/sebayt/Backend/models/paymentGateway.js)
- Add exported query functions (findAll, findByName).

#### [MODIFY] [studentTransaction.js](file:///d:/sebayt/Backend/models/studentTransaction.js)
- Add exported functions (createMany/insertMany, findByLms with pagination).

#### [MODIFY] [lmsConfiguration.js](file:///d:/sebayt/Backend/models/lmsConfiguration.js)
- Add `findLmsConfigurationById(lmsId)` exported function (needed to fetch Currency).

---

### Config & Utils

#### [MODIFY] [permissions.js](file:///d:/sebayt/Backend/config/permissions.js)
- Add two new permission entries:
  - `{ key: 'manage_enrollments', label: 'Manage enrollments', description: 'Enroll students, review extension requests.' }`
  - `{ key: 'view_transactions', label: 'View transactions', description: 'View transaction logs and financial analytics.' }`

#### [NEW] [encryption.js](file:///d:/sebayt/Backend/utils/encryption.js)
- AES-256-GCM encrypt/decrypt using `process.env.CREDENTIAL_ENCRYPTION_KEY`.
- `encrypt(plainObject) → { iv, authTag, data }` (base64 encoded).
- `decrypt(encryptedObject) → plainObject`.
- `maskCredentials(plainObject) → maskedObject` (show only last 4 chars of each string value).

#### [NEW] [studentAuth.js](file:///d:/sebayt/Backend/middleware/studentAuth.js)
- `requireStudentAuth` middleware: decode student JWT → set `req.studentId`, `req.lmsId`.
- Uses same `jsonwebtoken` library with `process.env.STUDENT_TOKEN_SECRET`.

---

### Payment Gateway Architecture (Strategy Pattern — FR-31)

#### [NEW] [paymentGateways/](file:///d:/sebayt/Backend/services/paymentGateways/) directory
- **`index.js`** — `PaymentGatewayFactory`: reads tenant's active `ClientPaymentGateway`, decrypts credentials, returns the correct adapter. Respects `process.env.PAYMENT_SANDBOX_MODE`.
- **`baseAdapter.js`** — Base class/interface defining `charge(amount, currency, metadata)` → `{ transactionId, status }` and `validateCredentials(credentials)` → `boolean`.
- **`mockAdapter.js`** — Sandbox adapter: always succeeds, returns a generated `mock_txn_*` ID.
- **`stripeAdapter.js`** — Example adapter: parses `credentials.secret_key`, calls Stripe (or validates key format). Real HTTP calls only when sandbox mode is OFF.

> [!NOTE]
> `PAYMENT_SANDBOX_MODE=true` (env var) routes ALL tenants to `mockAdapter` regardless of their configured gateway. This is a global flag, not per-tenant. Documented limitation.

---

### Service Layer

#### [NEW] [commerceService.js](file:///d:/sebayt/Backend/services/commerceService.js)
**Monetization Plan CRUD (FR-14, FR-15, Op 8.9.5.1)**
- `createMonetizationPlan(adminId, lmsId, data)` — validates asset ownership (Course via Category_ID → Category.LMS_ID, Bundle/Category via LMS_ID, Platform → asset_id=null), validates monetization_type enum, validates default_policy required for ONE_TIME/MANUAL_ONLY, creates plan.
- `listMonetizationPlans(adminId, lmsId)` — returns all plans for the LMS.
- `getMonetizationPlan(adminId, lmsId, planId)` — returns single plan.
- `resolveExpiresAt(plan, enrollDate)` — FR-15 helper: LIFETIME→null, EXPIRES_AFTER_X→enrollDate + duration_days, ENDS_ON_DATE→fixed_end_date snapshot.

#### [NEW] [couponService.js](file:///d:/sebayt/Backend/services/couponService.js)
**Coupon CRUD (FR-17, Op 8.9.5.2)**
- `createCoupon(adminId, lmsId, data)` — validates coupon_name (no spaces), coupon_type ∈ {percentage, fixed}, discount_Value > 0, validates all Monetization_plans_IDs belong to same LMS.
- `listCoupons(adminId, lmsId)`.
- `validateCoupon(lmsId, couponName, cartItems)` — checks Minimum_Activation against cart total, returns applicable items and per-item discount splits.
  - **Percentage**: apply `discount_Value%` to each eligible item independently.
  - **Fixed**: distribute `discount_Value` proportionally across eligible items by each item's share of eligible subtotal, capped at eligible subtotal.

#### [NEW] [checkoutService.js](file:///d:/sebayt/Backend/services/checkoutService.js)
**Cart & Checkout (FR-18, FR-32)**
- `processCheckout(studentId, lmsId, { items: [{ monetizationPlanId }], couponName, gatewayType, idempotencyKey })`
  1. **Idempotency check**: in-memory Map keyed by `LMS_ID:Student_ID:idempotencyKey`, TTL ~10 min. If hit, return cached result.
  2. **Resolve plans**: fetch all monetizationPlanIds, verify all belong to LMS.
  3. **Calculate totals**: sum item prices.
  4. **Apply coupon** (if provided): validate via `couponService.validateCoupon`, compute per-item DiscountApplied.
  5. **Fetch Currency**: from `LmsConfiguration.Currency`.
  6. **Charge via gateway**: `PaymentGatewayFactory.getAdapter(lmsId, gatewayType).charge(totalAmount, currency, metadata)` → single `GatewayTransactionID`.
  7. **Create studentTransaction docs**: one per cart item, all sharing same `GatewayTransactionID`.
  8. **Create Enrollment docs**: one per cart item, `Expires_At` resolved via `resolveExpiresAt`. SUBSCRIPTION plans create enrollment with `Expires_At = null` (TODO: recurring billing).
  9. **Cache result** for idempotency.
  10. Return transaction + enrollment summaries.

> [!NOTE]
> **Access check contract** (documented in code): A student currently has access to asset X if at least one Enrollment row exists for `LMS_ID + Student_ID + asset_type + asset_id` where `Expires_At IS NULL OR Expires_At > now`.

> [!NOTE]  
> **Overlapping plans**: If a course belongs to a Category/Platform that also has its own plan, the most specific asset-level plan takes precedence for pricing. Comment in code.

> [!NOTE]
> **Access resolution gap (TODO)**: Enrollment rows are created at the exact `asset_type/asset_id` of the purchased plan — Bundle purchases do NOT explode into per-course rows. Whether a Bundle/Category/Platform enrollment grants access to individual courses is a separate access-resolution concern for the course player.

#### [NEW] [enrollmentService.js](file:///d:/sebayt/Backend/services/enrollmentService.js)
**Manual Enrollment (FR-19)**
- `manualEnroll(adminId, lmsId, { studentId, asset_type, asset_id, expiresAt })` — admin-facing, creates Enrollment with `Monetization_Plan_ID = null`, no studentTransaction. Validates student belongs to LMS. Validates asset ownership.
- `listEnrollments(adminId, lmsId)` — list all enrollments for the LMS.

#### [NEW] [extensionRequestService.js](file:///d:/sebayt/Backend/services/extensionRequestService.js)
**Extension Requests (FR-16)**
- `submitExtensionRequest(studentId, lmsId, { enrollmentId, message })`:
  1. Verify enrollment belongs to student+LMS.
  2. Check `Expires_At !== null` (reject if Lifetime).
  3. Check `allow_extension_request`: if `Enrollment.Monetization_Plan_ID` is set → look up plan's `default_policy.allow_extension_request`; if false, reject. If plan ID is null or plan not found → default to allowing.
  4. Create ExtensionRequest (status=PENDING).
- `reviewExtensionRequest(adminId, lmsId, { requestId, action, newExpiresAt, adminResponseNote })`:
  1. RBAC check: `manage_enrollments`.
  2. If APPROVE → update `Enrollment.Expires_At = newExpiresAt`, set request status=APPROVED.
  3. If DISAPPROVE → set status=DISAPPROVED, no enrollment change.

#### [NEW] [paymentGatewayService.js](file:///d:/sebayt/Backend/services/paymentGatewayService.js)
**Gateway Configuration (FR-31, Op 8.9.5.3)**
- `listAvailableGateways()` — returns all PaymentGateway seed data (Name, Logo, Required_Fields).
- `configureGateway(adminId, lmsId, { gatewayType, credentials })`:
  1. RBAC: `manage_payments`.
  2. Validate `gatewayType` matches a PaymentGateway.Name.
  3. Validate credentials (adapter `validateCredentials()` or non-empty check).
  4. Encrypt credentials.
  5. Upsert ClientPaymentGateway, set `isActive = true`.
- `getConfiguredGateways(adminId, lmsId)` — returns gateway configs with **masked** credentials.
- `getActiveGateways(lmsId)` — student-facing, returns only active gateways (Name + Logo, no credentials).

#### [NEW] [transactionService.js](file:///d:/sebayt/Backend/services/transactionService.js)
**Transaction Logs (FR-32)**
- `listTransactions(adminId, lmsId, { page, limit })` — RBAC: `view_transactions`. Returns transactions with resolved asset names via lookups:
  - `monetizationPlanID → plan.asset_type/asset_id → Course.Title / Bundle.Bundle_name / Category.Category_Name`
  - Direct `Course.findById` without LMS_ID filter is the **documented exception** (Course has no LMS_ID).

---

### Route Layer (Controllers)

#### [MODIFY] [monetizationPlans.js](file:///d:/sebayt/Backend/routes/monetizationPlans.js)
- `POST /` — create plan (admin, `manage_payments`)
- `GET /?lmsId=` — list plans (admin, `manage_payments`)
- `GET /:id?lmsId=` — get plan (admin, `manage_payments`)

#### [MODIFY] [coupons.js](file:///d:/sebayt/Backend/routes/coupons.js)
- `POST /` — create coupon (admin, `manage_payments`)
- `GET /?lmsId=` — list coupons (admin, `manage_payments`)

#### [NEW] [checkout.js](file:///d:/sebayt/Backend/routes/checkout.js)
- `POST /` — process checkout (student, `requireStudentAuth`)
- Register in routes/index.js: `router.use('/checkout', require('./checkout'))`

#### [MODIFY] [enrollments.js](file:///d:/sebayt/Backend/routes/enrollments.js)
- `POST /manual` — manual enrollment (admin, `manage_enrollments`)
- `GET /?lmsId=` — list enrollments (admin, `manage_enrollments`)

#### [NEW] [extensionRequests.js](file:///d:/sebayt/Backend/routes/extensionRequests.js)
- `POST /` — student submits request (student, `requireStudentAuth`)
- `GET /?lmsId=` — admin lists requests (admin, `manage_enrollments`)
- `POST /:id/review` — admin approves/disapproves (admin, `manage_enrollments`)
- Register in routes/index.js: `router.use('/extension-requests', require('./extensionRequests'))`

#### [MODIFY] [clientPaymentGateways.js](file:///d:/sebayt/Backend/routes/clientPaymentGateways.js)
- `POST /` — configure gateway (admin, `manage_payments`)
- `GET /?lmsId=` — get configured gateways (admin, `manage_payments`) — masked credentials
- `GET /active?lmsId=` — student-facing, active gateways only (no credentials)

#### [MODIFY] [paymentGateways.js](file:///d:/sebayt/Backend/routes/paymentGateways.js)
- `GET /` — list available gateway types (admin, auth required)

#### [MODIFY] [studentTransactions.js](file:///d:/sebayt/Backend/routes/studentTransactions.js)
- `GET /?lmsId=` — list transactions (admin, `view_transactions`)

#### [MODIFY] [index.js](file:///d:/sebayt/Backend/routes/index.js)
- Add `router.use('/checkout', require('./checkout'))`
- Add `router.use('/extension-requests', require('./extensionRequests'))`

---

### Frontend (Step 3 — Gateway Configuration)

#### [NEW] [GatewayConfig.jsx](file:///d:/sebayt/frontend/src/app/dashboard/payments/page.js)
**`"use client"` Next.js page for `/dashboard/payments`**
- Fetches PaymentGateway seed data (`/api/payment-gateways`) for `Required_Fields`.
- Fetches configured gateways (`/api/client-payment-gateways?lmsId=`) — shows masked credentials for already-configured gateways.
- Dropdown to select gateway type.
- Dynamically renders form fields based on `Required_Fields[].field_name`, `field_type`, `Options`.
- Never pre-fills raw credentials; shows "••••1234" mask.
- Submit calls `POST /api/client-payment-gateways` with gateway type + credentials.
- Uses the project's Tailwind + brand design tokens.

#### [MODIFY] [api.js](file:///d:/sebayt/frontend/src/lib/api.js)
- Add API functions: `getPaymentGateways()`, `getConfiguredGateways(lmsId)`, `configureGateway(payload)`.

---

### Testing Strategy

#### [NEW] [Backend/tests/checkout.test.js](file:///d:/sebayt/Backend/tests/checkout.test.js)
- Unit tests for cart checkout logic:
  - Coupon validation (percentage & fixed, multi-item splitting, cart-total floor).
  - `resolveExpiresAt` for each policy type.
  - Idempotency (duplicate key returns cached result).
  - Mock adapter used when `PAYMENT_SANDBOX_MODE=true`.
- No live HTTP calls — all gateway interactions use mock adapter.

---

## Verification Plan

### Automated Tests
1. `node Backend/tests/checkout.test.js` — unit tests for core checkout/coupon logic.
2. Manual API smoke test via curl/Postman for each endpoint.

### Manual Verification
- Start backend with `PAYMENT_SANDBOX_MODE=true`.
- Create a monetization plan, coupon, configure a gateway (mock), and run a checkout flow.
- Verify enrollment records are created with correct `Expires_At`.
- Verify transaction records share the same `GatewayTransactionID`.
- Verify extension request flow (submit → approve → enrollment updated).
- Verify masked credentials in gateway config response.
- Verify frontend gateway configuration page renders dynamic fields.

---

## File Creation/Modification Summary

| Action | Path |
|--------|------|
| MODIFY | `Backend/models/enrollment.js` — add LMS_ID index + CRUD exports |
| MODIFY | `Backend/models/monetizationPlan.js` — add CRUD exports |
| MODIFY | `Backend/models/coupon.js` — add CRUD exports |
| MODIFY | `Backend/models/clientPaymentGateway.js` — add CRUD exports |
| MODIFY | `Backend/models/paymentGateway.js` — add query exports |
| MODIFY | `Backend/models/studentTransaction.js` — add CRUD exports |
| MODIFY | `Backend/models/lmsConfiguration.js` — add findById export |
| MODIFY | `Backend/config/permissions.js` — add 2 new permission keys |
| MODIFY | `Backend/routes/index.js` — register 2 new route modules |
| MODIFY | `Backend/routes/monetizationPlans.js` — implement endpoints |
| MODIFY | `Backend/routes/coupons.js` — implement endpoints |
| MODIFY | `Backend/routes/enrollments.js` — implement endpoints |
| MODIFY | `Backend/routes/clientPaymentGateways.js` — implement endpoints |
| MODIFY | `Backend/routes/paymentGateways.js` — implement endpoints |
| MODIFY | `Backend/routes/studentTransactions.js` — implement endpoints |
| MODIFY | `frontend/src/lib/api.js` — add gateway API functions |
| NEW | `Backend/models/extensionRequest.js` |
| NEW | `Backend/middleware/studentAuth.js` |
| NEW | `Backend/utils/encryption.js` |
| NEW | `Backend/services/commerceService.js` |
| NEW | `Backend/services/couponService.js` |
| NEW | `Backend/services/checkoutService.js` |
| NEW | `Backend/services/enrollmentService.js` |
| NEW | `Backend/services/extensionRequestService.js` |
| NEW | `Backend/services/paymentGatewayService.js` |
| NEW | `Backend/services/transactionService.js` |
| NEW | `Backend/services/paymentGateways/index.js` |
| NEW | `Backend/services/paymentGateways/baseAdapter.js` |
| NEW | `Backend/services/paymentGateways/mockAdapter.js` |
| NEW | `Backend/services/paymentGateways/stripeAdapter.js` |
| NEW | `Backend/routes/checkout.js` |
| NEW | `Backend/routes/extensionRequests.js` |
| NEW | `frontend/src/app/dashboard/payments/page.js` |
| NEW | `Backend/tests/checkout.test.js` |
