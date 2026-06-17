# Enrollment and Commerce Endpoints

These endpoints govern student checkout, coupons, payment webhooks, and student-facing extension requests.

## POST `/api/lms/:domain/cart/apply-coupon`
- **Description:** Validates a coupon against a shopping cart and computes the applicable discount without mutating server state.
- **Auth Requirement:** None.
- **Request Body:** 
  - `coupon_name` (String, required): Name of the coupon.
  - `items` (Array, required): Array containing objects with `monetizationPlanId` (String).
- **Response Shape (Success):** 
  ```json
  {
    "success": true,
    "data": {
      "couponName": "SAVE20",
      "couponType": "percentage",
      "discountValue": 20,
      "cartTotal": 100,
      "totalDiscount": 20,
      "newTotal": 80,
      "items": [
        { "monetizationPlanId": "...", "price": 100, "discount": 20, "finalPrice": 80 }
      ]
    }
  }
  ```
  **Status Code:** 200 OK.
- **Error Responses:**
  - `400 Bad Request`: Missing coupon_name, empty cart, cart total below `Minimum_Activation`, or coupon does not apply to any items in the cart.
  - `403 Forbidden`: Cart items do not belong to the LMS.
  - `404 Not Found`: Coupon or Monetization plan(s) not found.
- **Side Effects:** Calculates math dynamically.
- **Mongoose Models:** Reads `LmsConfiguration`, `Coupon`, `MonetizationPlan`.

## POST `/api/lms/:domain/checkout/initiate`
- **Description:** Initiates a checkout session for the cart items using the selected payment gateway.
- **Auth Requirement:** Student JWT Auth.
- **Request Body:** 
  - `items` (Array, required): Array of objects with `monetizationPlanId`.
  - `gatewayType` (String, required): Name of the gateway (e.g. "Stripe", "Mock").
  - `couponName` (String, optional).
- **Response Shape (Success):** 
  ```json
  {
    "success": true,
    "data": {
      "status": "pending", // or "completed" for sandbox
      "sessionId": "...",
      "redirectUrl": "https://...",
      "totalCharge": 80,
      "currency": "USD"
    }
  }
  ```
  **Status Code:** 200 OK (if pending session created), 201 Created (if sandbox payment completed immediately).
- **Error Responses:**
  - `400 Bad Request`: Missing required fields, empty cart, or gateway inactive.
  - `401 Unauthorized`: Missing or invalid token.
  - `403 Forbidden`: Token mismatch or cart items belong to a different LMS.
  - `404 Not Found`: Monetization plans not found.
- **Side Effects:** Creates a payment session with the provider adapter. If using `Mock` gateway, completes transaction synchronously, creating `StudentTransaction` and `Enrollment`.
- **Mongoose Models:** Reads `LmsConfiguration`, `MonetizationPlan`, `Coupon`, `ClientPaymentGateway`. Writes `StudentTransaction`, `Enrollment` (only in sandbox mode).

## POST `/api/lms/:domain/webhooks/payment/:gatewayType`
- **Description:** Process an inbound payment webhook callback to grant enrollment. Idempotent based on `gatewayTransactionId`.
- **Auth Requirement:** None (Signature verified via Gateway Adapter).
- **Request Body:** Gateway-specific JSON payload representing the event.
- **Response Shape (Success):** 
  ```json
  {
    "success": true,
    "data": {
      "status": "processed", // or "already_processed", or "ignored"
      "gatewayTransactionId": "...",
      "transactions": 1,
      "enrollments": [...]
    }
  }
  ```
  **Status Code:** 200 OK.
- **Error Responses:**
  - `400 Bad Request`: Invalid webhook signature, missing `gatewayTransactionId`, missing `studentId`, missing `items`.
  - `404 Not Found`: LMS not found.
- **Side Effects:** Idempotency checks `StudentTransaction`. Creates `StudentTransaction` and `Enrollment`.
- **Mongoose Models:** Reads `LmsConfiguration`, `StudentTransaction`, `MonetizationPlan`. Writes `StudentTransaction`, `Enrollment`.

## POST `/api/lms/:domain/enrollments/:id/request-extension`
- **Description:** Submits a request by the student to extend a non-lifetime enrollment.
- **Auth Requirement:** Student JWT Auth.
- **Request Body:** 
  - `message` (String, required): Reason for request.
- **Response Shape (Success):** 
  ```json
  {
    "success": true,
    "data": {
      "id": "...",
      "status": "PENDING",
      "message": "..."
    }
  }
  ```
  **Status Code:** 201 Created.
- **Error Responses:**
  - `400 Bad Request`: Enrollment is lifetime, plan disables requests, missing message.
  - `401 Unauthorized`: Missing or invalid token.
  - `403 Forbidden`: Enrollment doesn't belong to the student or LMS.
  - `404 Not Found`: Enrollment not found.
  - `409 Conflict`: Pending request already exists.
- **Side Effects:** Creates `ExtensionRequest`.
- **Mongoose Models:** Reads `Enrollment`, `MonetizationPlan`, `ExtensionRequest`. Writes `ExtensionRequest`.

---

## ⚠️ Legacy / Duplicate Endpoints

The following endpoints were discovered during audit and appear to handle similar student concerns outside the `:domain` router paradigm.

### POST `/api/checkout`
- **Description:** Process cart checkout (student-facing).
- **Auth Requirement:** Student JWT Auth.
- **Status:** **Needs Reconciliation** (Duplicates `/api/lms/:domain/checkout/initiate`).

### GET `/api/checkout/gateways`
- **Description:** List active gateways for checkout.
- **Auth Requirement:** Student JWT Auth.
- **Status:** Legacy endpoint.

### POST `/api/extension-requests`
- **Description:** Student submits an extension request.
- **Auth Requirement:** Student JWT Auth.
- **Status:** **Needs Reconciliation** (Duplicates `/api/lms/:domain/enrollments/:id/request-extension`).
