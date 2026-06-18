# AGENTS.md — SEBAYT

Shared instructions for AI / agentic coding tools working in this repo. For the full detail, read **`CLAUDE.md`** (most complete) and **`PROJECT_DESIGN_INSTRUCTIONS.md`** (normative backend rules). `GEMINI.md` mirrors this context.

## What this is
SEBAYT is a multi-tenant LMS **builder** — **"Shopify, but for LMSs."** Creators spin up their own LMS; each created LMS is a **tenant**, and every authenticated request is scoped to one tenant via `LMS_ID`.

## North star: the database design
**`db_design`** (a single file at the repo root) is the authoritative schema spec for the entire product and encodes most of the feature scope and requirements. **Read it before designing or building ANY feature or model.** Make new business requirements *fit* the existing schema rather than inventing parallel structures; if something genuinely doesn't fit, surface that tension explicitly instead of diverging silently. It is a raw spec (pasted from the design document), so the formatting is rough.

## Three applications (monorepo)
| Directory | Role | Audience |
|---|---|---|
| `Backend/` | Platform API (Node/Express + MongoDB), serves all tenants | Admins + students |
| `frontend/` | Platform **admin console** (Next.js) — where LMS creators build/control their LMSs | LMS creators / admins |
| `client-frontend/` | Per-tenant **student storefront** (Next.js) — **empty/not yet scaffolded** | Students of each tenant |

## Two user types (don't conflate)
- **Admins** — `Backend/middleware/auth.js`, JWT via `AUTH_TOKEN_SECRET`, served by `frontend/`.
- **Students** — `Backend/middleware/studentAuth.js`, JWT via `STUDENT_TOKEN_SECRET` (payload `{ sub: studentId, lmsId }`), served by `client-frontend/`. Student endpoints are domain-scoped under `/api/lms/:domain/*`.

## Tenant addressing (subdomains & custom domains)
Each LMS picks a **unique subdomain** off the platform domain (e.g. `myschool.<platform-domain>`); a **custom domain** may later point at the same LMS. Today the tenant key is the single, unique `LMS_Domain` field on `lmsConfiguration`, resolved by exact match (`resolveLmsByDomain`). **SSL / Caddy provisioning is deferred — do not build it yet**, but keep domain handling extensible. **For local work use `localhost` as the platform domain and per-tenant subdomains off it** (e.g. `myschool.localhost`); don't hardcode a production domain or assume HTTPS.

## Backend architecture (MSC, REST-only)
Request flow: `routes/<module>.js` → `services/<module>Service.js` → `models/<module>.js` → MongoDB.
- **routes/** — thin HTTP handlers; no business logic, no direct DB calls.
- **services/** — business logic + validation; call exported model functions, don't define schemas.
- **models/** — Mongoose schema + model + exported DB helpers.
JSON only, envelope `{ success, message, data? }`. JS style: `const` by default, `let` only when reassigning, never `var`; functional, minimal abstraction. These rules are normative — see `PROJECT_DESIGN_INSTRUCTIONS.md`.

## Commands
- Backend: `cd Backend && npm start` (connects MongoDB, listens on `PORT`, default 3001). Tests run directly, e.g. `node Backend/tests/checkout.test.js`. No `lint`/`test` npm scripts.
- Frontend: `cd frontend && npm run dev | build | start | lint`.

## Client-frontend theming is admin-controlled (MANDATORY)

The `client-frontend/` storefront's entire look is controlled by **LMS Admins**, via a per-tenant website config (theme/content/sections) in `lmsConfiguration.Meta_Data.website` (edited at `frontend/.../dashboard/settings/`, defaulted in `Backend/config/websiteDefaults.js`, served as `lms.metaData.website`). It is applied as `--site-*` CSS tokens on `.website-shell` and consumed by `.site-*` classes in `client-frontend/src/app/globals.css`.

**Every component/edit in `client-frontend/` MUST conform to this theme — never generate a component that doesn't.** Render inside `.website-shell`; style only via `.site-*` classes or new classes that read the `--site-*` tokens; **never hardcode** colors/fonts/radii/shadows or bypass the tokens. Pull copy, branding, and section visibility from the admin config — don't invent fixed values. New sections go through the section system (`WEBSITE_SECTION_IDS` + `sectionComponents` + `sections[].enabled` + `website.content`). If a style needs something the theme lacks, extend the theme system (defaults + admin editor) first — don't bake it into the component. See `CLAUDE.md` for the full rule.

## Before you build
1. Read `db_design` and confirm field names/relationships.
2. Identify which of the three apps you're touching and which user type it serves.
3. For backend work, follow MSC strictly and keep tenant scoping (`LMS_ID` / `:domain`) intact.
