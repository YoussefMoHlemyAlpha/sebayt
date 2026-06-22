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
 * Return the authenticated student's current profile.
 */
export const getStudentProfile = (tenant, token) =>
  request(tenantPath(tenant, '/students/me'), {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

/**
 * Decision 35: which required fields (added after signup) are still unfilled.
 * Returns { complete, missingRequiredFields }.
 */
export const getProfileStatus = (tenant, token) =>
  request(tenantPath(tenant, '/students/me/profile-status'), {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

/**
 * Update the authenticated student's core and admin-defined profile fields.
 */
export const updateStudentProfile = (tenant, token, payload) =>
  request(tenantPath(tenant, '/students/me'), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`
    },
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

const authHeaders = (token) => ({ Authorization: `Bearer ${token}` });

// ── Learning (course player, quizzes, certificates) — all student-authed ──

export const getMyCourses = (tenant, token) =>
  request(tenantPath(tenant, '/me/courses'), { headers: authHeaders(token) });

export const getCourseForLearning = (tenant, token, courseId) =>
  request(tenantPath(tenant, `/courses/${encodeURIComponent(courseId)}/learn`), {
    headers: authHeaders(token)
  });

// Decision 44 — refresh a section's signed content URL (e.g. when a long video's
// URL expires mid-playback). Returns { url, fileType, expiresAt }.
export const getSectionContentUrl = (tenant, token, courseId, sectionId) =>
  request(
    tenantPath(
      tenant,
      `/courses/${encodeURIComponent(courseId)}/sections/${encodeURIComponent(sectionId)}/content-url`
    ),
    { headers: authHeaders(token) }
  );

export const updateSectionProgress = (tenant, token, courseId, sectionId, payload) =>
  request(
    tenantPath(
      tenant,
      `/courses/${encodeURIComponent(courseId)}/sections/${encodeURIComponent(sectionId)}/progress`
    ),
    { method: 'POST', headers: authHeaders(token), body: JSON.stringify(payload || {}) }
  );

export const startQuiz = (tenant, token, courseId, sectionId) =>
  request(
    tenantPath(
      tenant,
      `/courses/${encodeURIComponent(courseId)}/sections/${encodeURIComponent(sectionId)}/quiz/start`
    ),
    { method: 'POST', headers: authHeaders(token) }
  );

export const submitQuiz = (tenant, token, courseId, sectionId, payload) =>
  request(
    tenantPath(
      tenant,
      `/courses/${encodeURIComponent(courseId)}/sections/${encodeURIComponent(sectionId)}/quiz/submit`
    ),
    { method: 'POST', headers: authHeaders(token), body: JSON.stringify(payload) }
  );

// Re-fetch a submission's result (e.g. after essays are graded).
export const getQuizResult = (tenant, token, submissionId) =>
  request(tenantPath(tenant, `/me/quiz-submissions/${encodeURIComponent(submissionId)}`), {
    headers: authHeaders(token)
  });

// All quizzes the student can take (course-linked + standalone), with status.
export const getMyQuizzes = (tenant, token) =>
  request(tenantPath(tenant, '/me/quizzes'), { headers: authHeaders(token) });

// Standalone (course-less) quiz attempt.
export const startStandaloneQuiz = (tenant, token, quizId) =>
  request(tenantPath(tenant, `/quizzes/${encodeURIComponent(quizId)}/start`), {
    method: 'POST',
    headers: authHeaders(token)
  });

export const submitStandaloneQuiz = (tenant, token, quizId, payload) =>
  request(tenantPath(tenant, `/quizzes/${encodeURIComponent(quizId)}/submit`), {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload)
  });

export const getMyCertificates = (tenant, token) =>
  request(tenantPath(tenant, '/me/certificates'), { headers: authHeaders(token) });

/**
 * Public certificate verification by serial (Decision 28). No auth required.
 * Returns { status: 'valid'|'revoked'|'not_found', holderName?, courseTitle?, issuedAt? }.
 */
export const verifyCertificate = (tenant, serial) =>
  request(tenantPath(tenant, `/verify/${encodeURIComponent(serial)}`));

// ── Commerce / storefront buying flow (Feature 1) ──
//
// Catalog + detail endpoints are public but personalise (buy eligibility) when a
// student token is supplied — pass it through as an optional Authorization header.

const maybeAuthHeaders = (token) => (token ? authHeaders(token) : {});

export const getCatalog = (tenant, token) =>
  request(tenantPath(tenant, '/catalog'), { headers: maybeAuthHeaders(token) });

export const getCourseDetail = (tenant, courseId, token) =>
  request(tenantPath(tenant, `/courses/${encodeURIComponent(courseId)}`), {
    headers: maybeAuthHeaders(token)
  });

export const getInstructorDetail = (tenant, instructorId, token) =>
  request(tenantPath(tenant, `/instructors/${encodeURIComponent(instructorId)}`), {
    headers: maybeAuthHeaders(token)
  });

export const getBundleDetail = (tenant, bundleId, token) =>
  request(tenantPath(tenant, `/bundles/${encodeURIComponent(bundleId)}`), {
    headers: maybeAuthHeaders(token)
  });

export const getCategoryDetail = (tenant, categoryId, token) =>
  request(tenantPath(tenant, `/categories/${encodeURIComponent(categoryId)}`), {
    headers: maybeAuthHeaders(token)
  });

export const getPricing = (tenant, token) =>
  request(tenantPath(tenant, '/pricing'), { headers: maybeAuthHeaders(token) });

export const getCheckoutGateways = (tenant) =>
  request(tenantPath(tenant, '/checkout/gateways'));

// ── Cart (server-persisted; all student-authed) ──

export const getCart = (tenant, token) =>
  request(tenantPath(tenant, '/cart'), { headers: authHeaders(token) });

export const addCartItem = (tenant, token, monetizationPlanId) =>
  request(tenantPath(tenant, '/cart/items'), {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ monetizationPlanId })
  });

export const removeCartItem = (tenant, token, monetizationPlanId) =>
  request(tenantPath(tenant, `/cart/items/${encodeURIComponent(monetizationPlanId)}`), {
    method: 'DELETE',
    headers: authHeaders(token)
  });

export const clearCart = (tenant, token) =>
  request(tenantPath(tenant, '/cart'), { method: 'DELETE', headers: authHeaders(token) });

export const validateCart = (tenant, token, couponName) =>
  request(tenantPath(tenant, '/cart/validate'), {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ couponName: couponName || null })
  });

// ── Coupon preview, checkout, free enrol, orders ──

export const applyCoupon = (tenant, couponName, items) =>
  request(tenantPath(tenant, '/cart/apply-coupon'), {
    method: 'POST',
    body: JSON.stringify({ coupon_name: couponName, items })
  });

/**
 * Initiate checkout. On a dirty cart the backend responds 409 with a structured
 * diff; that is surfaced on the thrown error as `.diff` so the UI can reconcile.
 */
export const initiateCheckout = async (tenant, token, payload) => {
  const response = await fetch(`${API_BASE_URL}${tenantPath(tenant, '/checkout/initiate')}`, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify(payload)
  });

  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error(`Checkout failed (${response.status})`);
  }

  if (!response.ok || !body.success) {
    const error = new Error(body?.message || `Checkout failed (${response.status})`);
    error.status = response.status;
    if (body && body.diff) {
      error.diff = body.diff;
    }
    throw error;
  }

  return body.data;
};

export const enrollFree = (tenant, token, monetizationPlanId) =>
  request(tenantPath(tenant, '/checkout/free'), {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ monetizationPlanId })
  });

export const getOrders = (tenant, token) =>
  request(tenantPath(tenant, '/me/orders'), { headers: authHeaders(token) });

// ── Access extension requests (Feature 2, Decision 14) ──

export const requestExtension = (tenant, token, enrollmentId, message) =>
  request(tenantPath(tenant, `/enrollments/${encodeURIComponent(enrollmentId)}/request-extension`), {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ enrollmentId, message })
  });

export const getMyExtensionRequests = (tenant, token) =>
  request(tenantPath(tenant, '/me/extension-requests'), { headers: authHeaders(token) });

// ── Notification center (Feature 9 — Decisions 41–43) ──

export const getStudentNotifications = (tenant, token) =>
  request(tenantPath(tenant, '/me/notifications'), { headers: authHeaders(token) });

export const getStudentNotificationUnreadCount = (tenant, token) =>
  request(tenantPath(tenant, '/me/notifications/unread-count'), { headers: authHeaders(token) });

export const markStudentNotificationRead = (tenant, token, notificationId) =>
  request(tenantPath(tenant, `/me/notifications/${encodeURIComponent(notificationId)}/read`), {
    method: 'POST',
    headers: authHeaders(token)
  });

export const markAllStudentNotificationsRead = (tenant, token) =>
  request(tenantPath(tenant, '/me/notifications/read-all'), {
    method: 'POST',
    headers: authHeaders(token)
  });

export const dismissStudentNotification = (tenant, token, notificationId) =>
  request(tenantPath(tenant, `/me/notifications/${encodeURIComponent(notificationId)}`), {
    method: 'DELETE',
    headers: authHeaders(token)
  });

export { API_BASE_URL, request };
