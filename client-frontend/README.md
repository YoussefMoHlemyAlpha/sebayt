# client-frontend — SEBAYT tenant storefront

The public, student-facing storefront rendered for **every LMS** created on the
platform. Which LMS (tenant) a visitor sees is determined entirely by the host
the request arrives on (subdomain or custom domain) — see
[`src/lib/tenant.js`](src/lib/tenant.js).

This is a Next.js 16 (App Router) app, matching the version used by the platform
admin console in [`../frontend`](../frontend).

## How tenant resolution works

```
myschool.localhost   →  tenant "myschool"        (subdomain off the root domain)
learn.acme.com       →  tenant "learn.acme.com"  (custom domain)
localhost            →  no tenant (platform root placeholder)
```

The resolved tenant string is sent to the backend as the `:domain` segment of
the domain-scoped student routes (`GET /api/lms/:domain`), where it is matched
against the LMS configuration's `LMS_Domain` field.

## Environment

Create `.env.local` (git-ignored):

```bash
# Base URL of the platform backend API
NEXT_PUBLIC_API_URL=http://localhost:3001/api

# The platform base domain tenant subdomains hang off (shared with the admin
# console; used to split subdomain vs custom domain)
NEXT_PUBLIC_LMS_BASE_DOMAIN=localhost
```

Both have sensible defaults (`http://localhost:3001/api` and `localhost`), so the
app runs without an `.env.local` for local development.

## Running locally

```bash
npm install
npm run dev        # http://localhost:3002
```

Ports in this monorepo: backend `3001`, admin frontend `3000`, this app `3002`.

### Testing per-tenant pages

Modern browsers resolve `*.localhost` to `127.0.0.1` automatically — no hosts
file needed. With the backend running and at least one LMS whose `LMS_Domain`
is e.g. `myschool`, open:

```
http://myschool.localhost:3002
```

Visiting `http://localhost:3002` (no subdomain) shows the platform-root
placeholder instead of a tenant.

> TLS / Caddy automatic-HTTPS provisioning for real subdomains and custom
> domains is deferred — local development uses plain HTTP on `*.localhost`.
