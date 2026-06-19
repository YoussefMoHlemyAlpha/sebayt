/**
 * Tenant (LMS) resolution from the request host.
 *
 * The client storefront serves EVERY LMS created by the platform. Which tenant
 * a request belongs to is determined entirely by the host it arrives on:
 *
 *   - Subdomain off the platform root domain:  myschool.localhost  →  tenant "myschool"
 *   - A custom domain pointed at an LMS:        learn.acme.com      →  tenant "learn.acme.com"
 *   - The bare root domain (no subdomain):      localhost           →  no tenant (platform root)
 *
 * The resulting `tenant` string is sent to the backend as the `:domain` path
 * segment (`/api/lms/:domain/...`), where it is matched exactly against the
 * `LMS_Domain` field on the LMS configuration.
 *
 * Convention (current): a subdomain tenant is identified by its label
 * (e.g. "myschool"); a custom-domain tenant is identified by its full host
 * (e.g. "learn.acme.com"). Creators store whichever value in `LMS_Domain`.
 * This mirrors the single-string `LMS_Domain` model in the backend today and
 * will evolve when the subdomain/custom-domain split lands in the schema.
 *
 * NOTE: TLS/Caddy provisioning is deferred — for local development use
 * `*.localhost` subdomains (browsers resolve them to 127.0.0.1 automatically),
 * e.g. http://myschool.localhost:3002.
 */

// The platform's base domain that tenant subdomains hang off. Shared with the
// admin console; override per environment via NEXT_PUBLIC_LMS_BASE_DOMAIN.
export const ROOT_DOMAIN = (
  process.env.NEXT_PUBLIC_LMS_BASE_DOMAIN || 'localhost'
).toLowerCase();

/**
 * Normalize a raw Host header value into a comparable hostname:
 * lowercases, strips the port, and removes a leading "www.".
 */
const normalizeHost = (rawHost) => {
  const host = String(rawHost || '')
    .toLowerCase()
    .trim()
    .split(':')[0]; // drop port

  return host.startsWith('www.') ? host.slice(4) : host;
};

/**
 * Parse a request host into a tenant descriptor.
 *
 * @param {string} rawHost - the raw `Host` header (or window.location.host)
 * @returns {{ tenant: string|null, type: 'subdomain'|'custom'|'root', host: string, rootDomain: string }}
 */
export const parseTenant = (rawHost) => {
  const host = normalizeHost(rawHost);
  const rootDomain = ROOT_DOMAIN;

  if (!host || host === rootDomain) {
    // Visiting the platform root with no tenant subdomain.
    return { tenant: null, type: 'root', host, rootDomain };
  }

  // Subdomain off the platform root, e.g. "myschool.localhost".
  if (host.endsWith(`.${rootDomain}`)) {
    const label = host.slice(0, -(`.${rootDomain}`.length));

    // Guard against an empty or nested-only label.
    if (!label) {
      return { tenant: null, type: 'root', host, rootDomain };
    }

    return { tenant: label, type: 'subdomain', host, rootDomain };
  }

  // Anything else is treated as a custom domain pointed at an LMS.
  return { tenant: host, type: 'custom', host, rootDomain };
};

/**
 * Build the canonical storefront host for a subdomain by swapping the host's
 * leftmost label, preserving the original port. Used to redirect an in-grace
 * previous subdomain to the live canonical one (Decision 48).
 *
 * @param {string} rawHost - the incoming Host header (may include a port)
 * @param {string} canonicalSubdomain - the tenant's current subdomain
 * @returns {string} e.g. "newlabel.localhost:3002"
 */
export const buildCanonicalHost = (rawHost, canonicalSubdomain) => {
  const port = String(rawHost || '').split(':')[1];
  const host = `${canonicalSubdomain}.${ROOT_DOMAIN}`;
  return port ? `${host}:${port}` : host;
};

/**
 * Client-side convenience: resolve the tenant from the browser location.
 * Returns a "root" descriptor during SSR (no window).
 */
export const getTenantFromWindow = () => {
  if (typeof window === 'undefined') {
    return { tenant: null, type: 'root', host: '', rootDomain: ROOT_DOMAIN };
  }

  return parseTenant(window.location.host);
};
