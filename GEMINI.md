# SEBAYT - Multi-tenant LMS Builder

## Project Overview

SEBAYT is a multi-tenant Learning Management System (LMS) builder platform — **"Shopify, but for LMSs."** Creators use it to spin up their own LMS; each created LMS is a **tenant**. Every authenticated request is scoped to a single tenant via an `LMS_ID`.

> **The database design is the north star.** `db_design` (a single file at the repo root) is the authoritative schema spec for the whole product and encodes most of the feature scope. **Read it before designing or building ANY feature or model**, and make new business requirements fit the existing schema rather than inventing parallel structures. If something doesn't fit, surface that explicitly. It is a raw spec (pasted from the design doc, so formatting is rough).

### The three applications (monorepo)
- **`Backend/`** — the **platform API** (Node.js/Express + MongoDB). One backend serving ALL tenants and both user types.
- **`frontend/`** — the **platform admin console** (Next.js). The app **LMS creators** use to build and control their LMSs.
- **`client-frontend/`** — the **tenant storefront** (Next.js): the student-facing site for each created LMS. **Currently an empty/planned directory** — scaffold it here for student-facing UI.

### Two user types (separate authentication flows)
- **Admins:** LMS staff (creators, instructors, owners, etc.). Handled via `Backend/middleware/auth.js`. Served by `frontend/`.
- **Students:** End consumers of a single tenant. Handled via `Backend/middleware/studentAuth.js` (JWT payload `{ sub: studentId, lmsId }`). Served by `client-frontend/`.

### Tenant addressing (subdomains & custom domains)
Each LMS picks a **unique subdomain** off the platform domain (e.g. `myschool.<platform-domain>`); a **custom domain** may later point at the same LMS. Today the tenant key is the single, unique `LMS_Domain` field on `lmsConfiguration`; student endpoints are domain-scoped under `/api/lms/:domain/*` and resolved by exact match (`resolveLmsByDomain`). **SSL/Caddy provisioning is deferred — not built yet.** For now use `localhost` as the platform domain and create per-tenant subdomains off it (e.g. `myschool.localhost`); don't hardcode a production domain or assume HTTPS.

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

### Frontend (Next.js) — `frontend/` (platform admin console)
- **Framework:** Next.js 16 using the App Router (`src/app/`).
- **Structure:**
  - Marketing/landing pages at the root (`/`, `/login`, etc.).
  - Authenticated admin app under `app/dashboard/`.
- **`client-frontend/`** (the tenant/student storefront) is a separate Next.js app, scaffolded and host-routed per tenant.
- **API Calls:** All backend requests MUST go through the `request` / `authedRequest` helpers in `src/lib/api.js`. Do not call `fetch` directly from components.
- **Session Management:** Stored in `localStorage`. Use the helpers defined in `src/lib/api.js` (e.g., `readSession`, `saveSession`) instead of touching `localStorage` directly.

### Client-frontend theming is admin-controlled (MANDATORY)
The `client-frontend/` storefront's entire look is controlled by **LMS Admins** via a per-tenant website config (theme/content/sections) in `lmsConfiguration.Meta_Data.website` (edited at `frontend/.../dashboard/settings/`, defaulted in `Backend/config/websiteDefaults.js`, served as `lms.metaData.website`). It is applied as `--site-*` CSS tokens on `.website-shell` and consumed by `.site-*` classes in `client-frontend/src/app/globals.css`.

**Every component/edit in `client-frontend/` MUST conform to this theme — never generate a component that doesn't.** Render inside `.website-shell`; style only via `.site-*` classes or new classes that read the `--site-*` tokens; **never hardcode** colors/fonts/radii/shadows or otherwise bypass the tokens. Pull copy, branding, and section visibility from the admin config (`website.content`/`website.sections`), not fixed values. New sections go through the section system (`WEBSITE_SECTION_IDS` + `sectionComponents` + `sections[].enabled` + `website.content`). If a needed style isn't in the theme, extend the theme system (defaults + admin editor) first. See `CLAUDE.md` for the full rule.

## Building and Running

### Backend
Navigate to the `Backend` directory:
```bash
cd Backend
npm start            # Starts the Express server (connects to MongoDB, listens on PORT 3001)
node tests/checkout.test.js   # Run the test suite
npm run seed         # Run prerequisite seeders (idempotent) — see seeders/
npm run db:reset     # Drop the database, then re-seed (fresh start)
```

Seeders live in `Backend/seeders/` (`index.js` is the ordered runner; `*.seeder.js` modules export idempotent seed functions). The PaymentGateway catalog is a prerequisite seeder.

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
- **`db_design`** (north star): authoritative schema spec for the whole product — read first; make features fit it.
- **`PROJECT_DESIGN_INSTRUCTIONS.md`**: Contains the normative rules for the backend architecture.
- **`student-api-docs/`**: endpoint docs for the student-facing `/api/lms/:domain/*` portal.
- **`CLAUDE.md`**: Contains detailed system behaviors, environmental variables setup, and architecture quirks (e.g., payment integrations and RBAC).
- **`implementation_plan.md`**: Design requirements for commerce and payments (FR-14 through FR-32).
- **Environment Variables:** Essential `.env` variables for the backend include `MONGODB_URI`, `AUTH_TOKEN_SECRET`, `STUDENT_TOKEN_SECRET`, `CREDENTIAL_ENCRYPTION_KEY`, and `PAYMENT_SANDBOX_MODE`.
