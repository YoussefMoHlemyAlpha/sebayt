/**
 * API client for the tenant storefront.
 *
 * Every tenant-scoped call targets the backend's domain-scoped student routes
 * (`/api/lms/:domain/...`). The `:domain` segment is the tenant identifier
 * resolved from the request host — see `@/lib/tenant`.
 *
 * These helpers are isomorphic: they run on the server (RSC / route handlers)
 * and in the browser. The tenant must be passed in explicitly so the caller
 * controls how it was resolved (Host header on the server, window on the client).
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

/**
 * Low-level request against the backend. Unwraps the standard
 * `{ success, message, data }` envelope and throws on failure.
 */
const request = async (path, options = {}) => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    // Tenant data is per-request and host-dependent; never serve it stale.
    cache: 'no-store',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error(`Request failed (${response.status})`);
  }

  if (!response.ok || !body.success) {
    const error = new Error(body?.message || `Request failed (${response.status})`);
    error.status = response.status;
    if (body && body.validationErrors) {
      error.validationErrors = body.validationErrors;
    }
    throw error;
  }

  return body.data;
};

const tenantPath = (tenant, suffix = '') =>
  `/lms/${encodeURIComponent(tenant)}${suffix}`;

/**
 * Public LMS profile (branding + basic info). No auth required.
 * @param {string} tenant
 */
export const getLmsProfile = (tenant) => request(tenantPath(tenant));

/**
 * Active registration fields for the tenant's sign-up form. No auth required.
 * @param {string} tenant
 */
export const getRegistrationFields = (tenant) =>
  request(tenantPath(tenant, '/registration-fields'));

/**
 * Register a new student. Returns `{ token, student }`.
 * On validation failure the thrown error carries `.validationErrors`
 * ([{ field, messages[] }]).
 */
export const registerStudent = (tenant, payload) =>
  request(tenantPath(tenant, '/register'), {
    method: 'POST',
    body: JSON.stringify(payload)
  });

/**
 * Log a student in. Returns `{ token, student }`.
 */
export const loginStudent = (tenant, payload) =>
  request(tenantPath(tenant, '/login'), {
    method: 'POST',
    body: JSON.stringify(payload)
  });

/**
 * Upload a single file for a registration file field. Returns lightweight
 * metadata `{ url, name, size, mimetype }` that is sent back as the field value.
 * Uses multipart/form-data (no JSON Content-Type).
 */
export const uploadRegistrationFile = async (tenant, file) => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_BASE_URL}${tenantPath(tenant, '/uploads')}`, {
    method: 'POST',
    body: formData
  });

  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error(`Upload failed (${response.status})`);
  }

  if (!response.ok || !body.success) {
    const error = new Error(body?.message || `Upload failed (${response.status})`);
    error.status = response.status;
    throw error;
  }

  return body.data;
};

export { API_BASE_URL, request };
