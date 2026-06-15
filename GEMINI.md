# SEBAYT - Multi-tenant LMS Builder

## Project Overview

SEBAYT is a multi-tenant Learning Management System (LMS) builder platform. The application is divided into a Node.js/Express Backend and a Next.js (React) Frontend. Every authenticated request is scoped to a single tenant via an `LMS_ID`.

The system has two distinct user types with separate authentication flows:
- **Admins:** LMS staff (instructors, owners, etc.). Handled via `Backend/middleware/auth.js`.
- **Students:** End consumers of a single tenant. Handled via `Backend/middleware/studentAuth.js`.

## Architecture & Conventions

### Backend (Node.js / Express)
- **Design Pattern:** Follows **MSC** (Model–Service–Controller) architecture.
  - `routes/` (Controllers): Thin HTTP handlers. Define endpoints, call services, return JSON. No business logic or direct DB calls.
  - `services/`: Contains all business logic and validation. Calls exported model functions.
  - `models/`: Mongoose schemas, models, and exported DB helper functions. Reusable and decoupled from services/routes.
- **REST-Only:** The backend is strictly a REST API returning JSON responses. It does not include a view layer (e.g., EJS).
- **Multi-tenancy:** Enforced by storing and querying against `LMS_ID` on nearly all Mongoose collections (Note: `course` model currently lacks `LMS_ID` which is a known gap).
- **JavaScript Standards:** 
  - Use `const` by default, `let` only for reassignment. Never use `var`.
  - Use functional programming style.
  - Keep files module-focused, avoid unnecessary layers/abstractions.

### Frontend (Next.js)
- **Framework:** Next.js 16 using the App Router (`src/app/`).
- **Structure:**
  - Marketing/landing pages at the root (`/`, `/login`, etc.).
  - Authenticated admin app under `app/dashboard/`.
- **API Calls:** All backend requests MUST go through the `request` / `authedRequest` helpers in `src/lib/api.js`. Do not call `fetch` directly from components.
- **Session Management:** Stored in `localStorage`. Use the helpers defined in `src/lib/api.js` (e.g., `readSession`, `saveSession`) instead of touching `localStorage` directly.

## Building and Running

### Backend
Navigate to the `Backend` directory:
```bash
cd Backend
npm start            # Starts the Express server (connects to MongoDB, listens on PORT 3001)
node tests/checkout.test.js   # Run the test suite
node seedGateways.js          # Seed PaymentGateway docs
```

### Frontend
Navigate to the `frontend` directory:
```bash
cd frontend
npm run dev          # Start the development server
npm run build        # Build for production
npm run start        # Start the production server
npm run lint         # Run ESLint
```

## Key Configuration & Documentation
- **`PROJECT_DESIGN_INSTRUCTIONS.md`**: Contains the normative rules for the backend architecture.
- **`CLAUDE.md`**: Contains detailed system behaviors, environmental variables setup, and architecture quirks (e.g., payment integrations and RBAC).
- **`implementation_plan.md`**: Design requirements for commerce and payments (FR-14 through FR-32).
- **Environment Variables:** Essential `.env` variables for the backend include `MONGODB_URI`, `AUTH_TOKEN_SECRET`, `STUDENT_TOKEN_SECRET`, `CREDENTIAL_ENCRYPTION_KEY`, and `PAYMENT_SANDBOX_MODE`.
