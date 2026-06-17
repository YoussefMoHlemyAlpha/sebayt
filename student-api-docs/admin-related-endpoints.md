# Admin Related Endpoints

These endpoints are used by LMS Admins to manage enrollments, commerce components, and transactions.

## POST `/api/lms/:domain/enrollments/manual`
- **Description:** Manually grants an enrollment to a student for an asset without a payment gateway transaction.
- **Auth Requirement:** Admin JWT Auth.
- **Request Body:** 
  - `studentId` (String, required)
  - `asset_type` (String, required): One of 'Course', 'Bundle', 'Category', 'Platform'.
  - `asset_id` (String, required unless 'Platform')
  - `expiresAt` (Date string, optional): Manual explicit expiration date.
- **Response Shape (Success):** 201 Created, returns the created Enrollment document.
- **Error Responses:** 400 Bad Request (missing fields, invalid asset), 401 Unauthorized, 403 Forbidden (insufficient permissions, not owner).
- **Side Effects:** Creates `Enrollment`. No `StudentTransaction` is generated.
- **Mongoose Models:** Reads `LmsConfiguration`, `Admin` (auth/permissions), `Course`/`Bundle`/`Category` (via ownership check). Writes `Enrollment`.

## PATCH `/api/lms/:domain/enrollments/:id/extension-review`
- **Description:** Allows an Admin to APPROVE or DISAPPROVE a student's pending extension request.
- **Auth Requirement:** Admin JWT Auth.
- **Request Body:** 
  - `action` (String, required): "APPROVE" or "DISAPPROVE".
  - `newExpiresAt` (Date string, required if APPROVE).
  - `adminResponseNote` (String, optional).
- **Response Shape (Success):** 200 OK, returns updated `ExtensionRequest` document.
- **Error Responses:** 400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found, 409 Conflict (request already reviewed).
- **Side Effects:** Updates `ExtensionRequest` status. If approved, modifies `Expires_At` on the `Enrollment`.
- **Mongoose Models:** Reads `ExtensionRequest`, `LmsConfiguration`, `Admin`. Writes `ExtensionRequest`, `Enrollment`.

---

## ⚠️ Legacy / Duplicate Admin Endpoints

The following admin endpoints were found during discovery and lack the explicit domain-scoped routing structure, or directly overlap with newer endpoints.

### POST `/api/enrollments/manual`
- **Description:** Manually enroll a student (Admin).
- **Auth Requirement:** Admin JWT Auth.
- **Request Body:** Requires an explicit `lmsId` payload.
- **Status:** **Needs Reconciliation** (Conflicts with `/api/lms/:domain/enrollments/manual`).

### GET `/api/enrollments`
- **Description:** List all enrollments for an LMS.
- **Auth Requirement:** Admin JWT Auth.

### GET `/api/student-transactions`
- **Description:** Fetch transaction logs for an LMS.
- **Auth Requirement:** Admin JWT Auth.

### POST `/api/coupons` & GET `/api/coupons`
- **Description:** Create and list coupons for an LMS.
- **Auth Requirement:** Admin JWT Auth.

### POST `/api/monetization-plans` & GET `/api/monetization-plans` & GET `/api/monetization-plans/:id`
- **Description:** Create, list, and fetch monetization plans for an LMS.
- **Auth Requirement:** Admin JWT Auth.

### GET `/api/extension-requests`
- **Description:** Admin lists requests for an LMS.
- **Auth Requirement:** Admin JWT Auth.

### POST `/api/extension-requests/:id/review`
- **Description:** Admin approves/disapproves extension requests.
- **Auth Requirement:** Admin JWT Auth.
- **Status:** **Needs Reconciliation** (Conflicts with `/api/lms/:domain/enrollments/:id/extension-review`).
