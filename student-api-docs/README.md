# SEBAYT Student & Commerce API Documentation

This directory contains the documentation for all API routes that read or write to the Student, Enrollment, Student_Transactions, Coupons, and Monetization Plans collections.

## Entities

### 1. [Student Account](student-account.md)
*Endpoints for student registration, login, profile, and dynamic registration field definitions.*
- **GET** `/api/lms/:domain/registration-fields` - Retrieve active registration fields configured for the LMS.
- **POST** `/api/lms/:domain/register` - Register a new student for the specified LMS domain.
- **POST** `/api/lms/:domain/login` - Authenticate an existing student via email or phone.
- **PATCH** `/api/lms/:domain/students/me` - Update the profile information for the authenticated student.

### 2. [Enrollment & Commerce](enrollment-commerce.md)
*Endpoints governing cart discounts, checkout initiation, webhooks, and extension requests.*
- **POST** `/api/lms/:domain/cart/apply-coupon` - Validates a coupon and computes the applicable discount dynamically.
- **POST** `/api/lms/:domain/checkout/initiate` - Initiates a checkout session via a payment gateway adapter.
- **POST** `/api/lms/:domain/webhooks/payment/:gatewayType` - Process an idempotent payment webhook to grant enrollments.
- **POST** `/api/lms/:domain/enrollments/:id/request-extension` - Student submits a request to extend an enrollment.

### 3. [Admin Related Endpoints](admin-related-endpoints.md)
*Admin-side operations for interacting with students, transactions, and enrollments.*
- **POST** `/api/lms/:domain/enrollments/manual` - Admin bypasses checkout to manually grant an enrollment.
- **PATCH** `/api/lms/:domain/enrollments/:id/extension-review` - Admin approves or disapproves an extension request.
- **GET** `/api/enrollments` - List all enrollments for an LMS.
- **GET** `/api/student-transactions` - List transaction logs.
- **POST / GET** `/api/coupons` - Create and list coupons.
- **POST / GET** `/api/monetization-plans` - Create, list, and fetch monetization plans.
- **GET** `/api/extension-requests` - List all extension requests for an LMS.

### 4. [Notifications](notifications.md)
*In-app notification center for the authenticated student (Feature 9).*
- **GET** `/api/lms/:domain/me/notifications` - List the student's recent notifications.
- **GET** `/api/lms/:domain/me/notifications/unread-count` - Unread count for the student.
- **POST** `/api/lms/:domain/me/notifications/:id/read` - Mark one notification read.
- **POST** `/api/lms/:domain/me/notifications/read-all` - Mark all read.
- **DELETE** `/api/lms/:domain/me/notifications/:id` - Dismiss (delete) one notification.

---

## ⚠️ Needs Reconciliation

During discovery, several duplicate or conflicting endpoints were found that overlap with the new Section 8.10 domain-scoped routes (`/api/lms/:domain/...`). These exist in parallel and should be evaluated for deprecation or consolidation to prevent split logic.

- **Manual Enrollment**
  - **New:** `POST /api/lms/:domain/enrollments/manual`
  - **Duplicate:** `POST /api/enrollments/manual`
- **Checkout Processing**
  - **New:** `POST /api/lms/:domain/checkout/initiate`
  - **Duplicate:** `POST /api/checkout`
- **Extension Requests (Student)**
  - **New:** `POST /api/lms/:domain/enrollments/:id/request-extension`
  - **Duplicate:** `POST /api/extension-requests`
- **Extension Review (Admin)**
  - **New:** `PATCH /api/lms/:domain/enrollments/:id/extension-review`
  - **Duplicate:** `POST /api/extension-requests/:id/review`

**Known Issue (Codebase Observation):** The original cart was specified to be maintained on the frontend/local-storage only; therefore, no backend cart CRUD state endpoints were created. The `/api/checkout` and `/api/checkout/gateways` routes might represent an older attempt at building a checkout flow prior to the Section 8.10 specifications.
