import { jwtDecode } from 'jwt-decode';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

const request = async (path, options = {}) => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const body = await response.json();

  if (!response.ok || !body.success) {
    const error = new Error(body.message || 'Request failed');
    error.status = response.status;
    if (body.validationErrors) {
      error.validationErrors = body.validationErrors;
    }
    // Course publish-validation surfaces a structured list of failing checks.
    if (body.checks) {
      error.checks = body.checks;
    }
    // Reference-guard (e.g. media delete blocked by course sections) usage list.
    if (body.usage) {
      error.usage = body.usage;
    }
    throw error;
  }

  return body.data;
};

export const signupAdmin = async (payload) => {
  return request('/admins/signup', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const signinAdmin = async (payload) => {
  return request('/admins/signin', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const saveSession = (session) => {
  window.localStorage.setItem('sebayt_admin_session', JSON.stringify(session));
};

export const readSession = () => {
  const rawSession = window.localStorage.getItem('sebayt_admin_session');

  if (!rawSession) {
    return null;
  }

  return JSON.parse(rawSession);
};

export const clearSession = () => {
  window.localStorage.removeItem('sebayt_admin_session');
};

// Decode the stored JWT and confirm it has not expired.
export const isSessionValid = () => {
  const session = readSession();

  if (!session || !session.token) {
    return false;
  }

  try {
    const { exp } = jwtDecode(session.token);

    return typeof exp === 'number' && exp * 1000 > Date.now();
  } catch {
    return false;
  }
};

// ----- Authenticated requests -----

const authedRequest = async (path, options = {}) => {
  const session = readSession();
  const token = session && session.token;

  return request(path, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  });
};

// ----- Current LMS selection (persisted locally) -----

const CURRENT_LMS_KEY = 'sebayt_current_lms';

export const readCurrentLmsId = () => {
  return window.localStorage.getItem(CURRENT_LMS_KEY);
};

export const saveCurrentLmsId = (lmsId) => {
  if (lmsId) {
    window.localStorage.setItem(CURRENT_LMS_KEY, String(lmsId));
  }
};

export const clearCurrentLmsId = () => {
  window.localStorage.removeItem(CURRENT_LMS_KEY);
};

// ----- Session / LMS -----

export const refreshSession = async () => {
  return authedRequest('/admins/me');
};

export const getMyLms = async () => {
  return authedRequest('/lms-configurations');
};

export const createLms = async (payload) => {
  return authedRequest('/lms-configurations', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

// ----- Domains (Feature 11) -----

export const checkSubdomainAvailable = async (subdomain) => {
  return authedRequest(`/lms-configurations/subdomain-available?subdomain=${encodeURIComponent(subdomain)}`);
};

export const getDomains = async (lmsId) => {
  return authedRequest(`/lms-configurations/${encodeURIComponent(lmsId)}/domains`);
};

export const changeSubdomain = async (lmsId, subdomain) => {
  return authedRequest(`/lms-configurations/${encodeURIComponent(lmsId)}/subdomain`, {
    method: 'PUT',
    body: JSON.stringify({ subdomain })
  });
};

export const addCustomDomain = async (lmsId, domain) => {
  return authedRequest(`/lms-configurations/${encodeURIComponent(lmsId)}/custom-domains`, {
    method: 'POST',
    body: JSON.stringify({ domain })
  });
};

export const verifyCustomDomain = async (lmsId, domain) => {
  return authedRequest(`/lms-configurations/${encodeURIComponent(lmsId)}/custom-domains/verify`, {
    method: 'POST',
    body: JSON.stringify({ domain })
  });
};

export const removeCustomDomain = async (lmsId, domain) => {
  return authedRequest(`/lms-configurations/${encodeURIComponent(lmsId)}/custom-domains`, {
    method: 'DELETE',
    body: JSON.stringify({ domain })
  });
};

export const getWebsiteConfiguration = async (lmsId) => {
  return authedRequest(`/lms-configurations/${encodeURIComponent(lmsId)}/website`);
};

export const updateWebsiteConfiguration = async (lmsId, payload) => {
  return authedRequest(`/lms-configurations/${encodeURIComponent(lmsId)}/website`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
};

// ----- Commerce settings (per-tenant buying capability, Decision 1) -----

export const getCommerceSettings = async (lmsId) => {
  return authedRequest(`/lms-configurations/${encodeURIComponent(lmsId)}/commerce-settings`);
};

export const updateCommerceSettings = async (lmsId, enabled) => {
  return authedRequest(`/lms-configurations/${encodeURIComponent(lmsId)}/commerce-settings`, {
    method: 'PUT',
    body: JSON.stringify({ enabled })
  });
};

// ----- Base currency (Decision 39) -----

export const getCurrencySettings = async (lmsId) => {
  return authedRequest(`/lms-configurations/${encodeURIComponent(lmsId)}/currency-settings`);
};

export const updateCurrencySettings = async (lmsId, currency) => {
  return authedRequest(`/lms-configurations/${encodeURIComponent(lmsId)}/currency-settings`, {
    method: 'PUT',
    body: JSON.stringify({ currency })
  });
};

// ----- Registration settings (dynamic sign-up form definition) -----

export const getRegistrationSettings = async (lmsId) => {
  return authedRequest(
    `/lms-configurations/${encodeURIComponent(lmsId)}/registration-settings`
  );
};

export const updateRegistrationSettings = async (lmsId, fields) => {
  return authedRequest(
    `/lms-configurations/${encodeURIComponent(lmsId)}/registration-settings`,
    {
      method: 'PUT',
      body: JSON.stringify({ fields })
    }
  );
};

// ----- Students (admin-side management) -----

export const getStudents = async (lmsId, { search } = {}) => {
  const params = new URLSearchParams({ lmsId });
  if (search) {
    params.set('search', search);
  }
  return authedRequest(`/students?${params.toString()}`);
};

export const getStudent = async (lmsId, studentId) => {
  return authedRequest(
    `/students/${encodeURIComponent(studentId)}?lmsId=${encodeURIComponent(lmsId)}`
  );
};

export const createStudent = async (payload) => {
  return authedRequest('/students', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const updateStudent = async (studentId, payload) => {
  return authedRequest(`/students/${encodeURIComponent(studentId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
};

export const setStudentStatus = async (studentId, lmsId, status) => {
  return authedRequest(`/students/${encodeURIComponent(studentId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ lmsId, status })
  });
};

export const deleteStudent = async (lmsId, studentId) => {
  return authedRequest(
    `/students/${encodeURIComponent(studentId)}?lmsId=${encodeURIComponent(lmsId)}`,
    { method: 'DELETE' }
  );
};

// ----- Roles -----

export const getPermissionCatalog = async () => {
  return authedRequest('/lms-roles/catalog');
};

export const getRoles = async (lmsId) => {
  return authedRequest(`/lms-roles?lmsId=${encodeURIComponent(lmsId)}`);
};

export const createRole = async (payload) => {
  return authedRequest('/lms-roles', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const updateRole = async (roleId, payload) => {
  return authedRequest(`/lms-roles/${roleId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
};

export const deleteRole = async (lmsId, roleId) => {
  return authedRequest(`/lms-roles/${roleId}?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

// ----- Team members (Feature 6) -----

export const getTeamMembers = async (lmsId) => {
  return authedRequest(`/team?lmsId=${encodeURIComponent(lmsId)}`);
};

export const changeMemberRole = async (lmsId, memberAdminId, roleId) => {
  return authedRequest(`/team/${memberAdminId}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ lmsId, roleId: roleId || null })
  });
};

export const removeMember = async (lmsId, memberAdminId) => {
  return authedRequest(`/team/${memberAdminId}?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

export const transferOwnership = async (lmsId, targetAdminId) => {
  return authedRequest('/team/transfer', {
    method: 'POST',
    body: JSON.stringify({ lmsId, targetAdminId })
  });
};

export const cancelTransfer = async (lmsId) => {
  return authedRequest(`/team/transfer?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

// ----- Invitations -----

export const sendInvitation = async (payload) => {
  return authedRequest('/invitations', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const getSentInvitations = async (lmsId) => {
  return authedRequest(`/invitations?lmsId=${encodeURIComponent(lmsId)}`);
};

export const respondInvitation = async (invitationId, action) => {
  return authedRequest(`/invitations/${invitationId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ action })
  });
};

export const revokeInvitation = async (lmsId, invitationId) => {
  return authedRequest(`/invitations/${invitationId}?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

export const resendInvitation = async (lmsId, invitationId) => {
  return authedRequest(`/invitations/${invitationId}/resend`, {
    method: 'POST',
    body: JSON.stringify({ lmsId })
  });
};

// ----- Notifications -----

export const getNotifications = async () => {
  return authedRequest('/notifications');
};

export const getNotificationUnreadCount = async () => {
  return authedRequest('/notifications/unread-count');
};

export const markNotificationRead = async (notificationId) => {
  return authedRequest(`/notifications/${notificationId}/read`, {
    method: 'POST'
  });
};

export const markAllNotificationsRead = async () => {
  return authedRequest('/notifications/read-all', {
    method: 'POST'
  });
};

export const dismissNotification = async (notificationId) => {
  return authedRequest(`/notifications/${notificationId}`, {
    method: 'DELETE'
  });
};

// ----- Payment Gateways -----

export const getPaymentGateways = async () => {
  return authedRequest('/payment-gateways');
};

export const getConfiguredGateways = async (lmsId) => {
  return authedRequest(`/client-payment-gateways?lmsId=${encodeURIComponent(lmsId)}`);
};

export const configureGateway = async (payload) => {
  return authedRequest('/client-payment-gateways', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const toggleGateway = async (gatewayId, lmsId, isActive) => {
  return authedRequest(`/client-payment-gateways/${gatewayId}/toggle`, {
    method: 'PATCH',
    body: JSON.stringify({ lmsId, isActive })
  });
};

// ----- Courses -----

export const getCourses = async (lmsId) => {
  return authedRequest(`/courses?lmsId=${encodeURIComponent(lmsId)}`);
};

export const getCourseFormOptions = async (lmsId) => {
  return authedRequest(`/courses/form-options?lmsId=${encodeURIComponent(lmsId)}`);
};

export const getCourse = async (lmsId, courseId) => {
  return authedRequest(`/courses/${courseId}?lmsId=${encodeURIComponent(lmsId)}`);
};

export const createCourse = async (payload) => {
  return authedRequest('/courses', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const updateCourse = async (courseId, payload) => {
  return authedRequest(`/courses/${courseId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
};

export const deleteCourse = async (lmsId, courseId) => {
  return authedRequest(`/courses/${courseId}?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

// Status + publish validity checks for a course (Decision 17).
export const getCoursePublishChecks = async (lmsId, courseId) => {
  return authedRequest(
    `/courses/${courseId}/publish-checks?lmsId=${encodeURIComponent(lmsId)}`
  );
};

export const getCoursePricingCoverage = async (lmsId, courseId) => {
  return authedRequest(
    `/courses/${courseId}/pricing-coverage?lmsId=${encodeURIComponent(lmsId)}`
  );
};

// Move a course between Draft / Published / Archived. Throws with `error.checks`
// (422) when publishing a course that fails the validity checks.
export const setCourseStatus = async (lmsId, courseId, status) => {
  return authedRequest(`/courses/${courseId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ lmsId, status })
  });
};

// ----- Bundles -----

export const getBundles = async (lmsId) => {
  return authedRequest(`/bundles?lmsId=${encodeURIComponent(lmsId)}`);
};

export const getBundle = async (lmsId, bundleId) => {
  return authedRequest(`/bundles/${bundleId}?lmsId=${encodeURIComponent(lmsId)}`);
};

export const createBundle = async (payload) => {
  return authedRequest('/bundles', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const updateBundle = async (bundleId, payload) => {
  return authedRequest(`/bundles/${bundleId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
};

export const deleteBundle = async (lmsId, bundleId) => {
  return authedRequest(`/bundles/${bundleId}?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

export const getBundlePublishChecks = async (lmsId, bundleId) => {
  return authedRequest(
    `/bundles/${bundleId}/publish-checks?lmsId=${encodeURIComponent(lmsId)}`
  );
};

export const getBundlePricingCoverage = async (lmsId, bundleId) => {
  return authedRequest(
    `/bundles/${bundleId}/pricing-coverage?lmsId=${encodeURIComponent(lmsId)}`
  );
};

export const setBundleStatus = async (lmsId, bundleId, status) => {
  return authedRequest(`/bundles/${bundleId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ lmsId, status })
  });
};

// ----- Monetization Plans -----

export const getMonetizationPlans = async (lmsId) => {
  return authedRequest(`/monetization-plans?lmsId=${encodeURIComponent(lmsId)}`);
};

export const createMonetizationPlan = async (payload) => {
  return authedRequest('/monetization-plans', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const updateMonetizationPlan = async (planId, payload) => {
  return authedRequest(`/monetization-plans/${encodeURIComponent(planId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
};

export const archiveMonetizationPlan = async (planId, lmsId, archived = true) => {
  return authedRequest(`/monetization-plans/${encodeURIComponent(planId)}/archive`, {
    method: 'PATCH',
    body: JSON.stringify({ lmsId, archived })
  });
};

// ----- Upload URL helper -----

export const getUploadUrl = (filePath) => {
  if (!filePath) {
    return '';
  }

  if (filePath.startsWith('http') || filePath.startsWith('data:')) {
    return filePath;
  }

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';
  const serverBase = apiBase.replace(/\/api\/?$/, '');

  return `${serverBase}${filePath.startsWith('/') ? filePath : `/${filePath}`}`;
};

// ----- Categories -----

export const getCategories = async (lmsId) => {
  return authedRequest(`/categories?lmsId=${encodeURIComponent(lmsId)}`);
};

export const getCategory = async (lmsId, categoryId) => {
  return authedRequest(`/categories/${categoryId}?lmsId=${encodeURIComponent(lmsId)}`);
};

export const createCategory = async (payload) => {
  return authedRequest('/categories', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const updateCategory = async (categoryId, payload) => {
  return authedRequest(`/categories/${categoryId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
};

export const deleteCategory = async (lmsId, categoryId) => {
  return authedRequest(`/categories/${categoryId}?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

// ----- Coupons -----

export const getCoupons = async (lmsId) => {
  return authedRequest(`/coupons?lmsId=${encodeURIComponent(lmsId)}`);
};

export const createCouponApi = async (payload) => {
  return authedRequest('/coupons', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const updateCouponApi = async (couponId, payload) => {
  return authedRequest(`/coupons/${encodeURIComponent(couponId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
};

export const deleteCouponApi = async (couponId, lmsId) => {
  return authedRequest(`/coupons/${encodeURIComponent(couponId)}?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

// ----- Instructors -----

export const getInstructors = async (lmsId) => {
  return authedRequest(`/instructors?lmsId=${encodeURIComponent(lmsId)}`);
};

export const getInstructor = async (lmsId, instructorId) => {
  return authedRequest(`/instructors/${instructorId}?lmsId=${encodeURIComponent(lmsId)}`);
};

export const createInstructor = async (payload) => {
  return authedRequest('/instructors', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const updateInstructor = async (instructorId, payload) => {
  return authedRequest(`/instructors/${instructorId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
};

export const deleteInstructor = async (lmsId, instructorId) => {
  return authedRequest(`/instructors/${instructorId}?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

// ----- Transactions -----

export const getTransactions = async (lmsId, page = 1, limit = 50) => {
  return authedRequest(`/student-transactions?lmsId=${encodeURIComponent(lmsId)}&page=${page}&limit=${limit}`);
};

export const refundTransaction = async (transactionId, lmsId, reason) => {
  return authedRequest(`/student-transactions/${encodeURIComponent(transactionId)}/refund`, {
    method: 'POST',
    body: JSON.stringify({ lmsId, reason })
  });
};

// ----- Enrollments -----

export const getEnrollments = async (lmsId) => {
  return authedRequest(`/enrollments?lmsId=${encodeURIComponent(lmsId)}`);
};

export const manualEnrollStudent = async (payload) => {
  return authedRequest('/enrollments/manual', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

// ----- Certificate templates -----

export const getCertificateTemplates = async (lmsId) => {
  return authedRequest(`/certificate-templates?lmsId=${encodeURIComponent(lmsId)}`);
};

export const getCertificateTemplate = async (lmsId, templateId) => {
  return authedRequest(`/certificate-templates/${templateId}?lmsId=${encodeURIComponent(lmsId)}`);
};

export const createCertificateTemplate = async (payload) => {
  return authedRequest('/certificate-templates', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const updateCertificateTemplate = async (templateId, payload) => {
  return authedRequest(`/certificate-templates/${templateId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
};

export const deleteCertificateTemplate = async (lmsId, templateId) => {
  return authedRequest(`/certificate-templates/${templateId}?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

// ----- Issued certificates (management) -----

export const getIssuedCertificates = async (lmsId) => {
  return authedRequest(`/issued-certificates?lmsId=${encodeURIComponent(lmsId)}`);
};

export const issueCertificate = async ({ lmsId, studentId, courseId }) => {
  return authedRequest('/issued-certificates/issue', {
    method: 'POST',
    body: JSON.stringify({ lmsId, studentId, courseId })
  });
};

export const reissueCertificate = async (lmsId, id) => {
  return authedRequest(`/issued-certificates/${id}/reissue`, {
    method: 'POST',
    body: JSON.stringify({ lmsId })
  });
};

export const revokeCertificate = async (lmsId, id, reason) => {
  return authedRequest(`/issued-certificates/${id}/revoke`, {
    method: 'POST',
    body: JSON.stringify({ lmsId, reason })
  });
};

export const retryCertificate = async (lmsId, id) => {
  return authedRequest(`/issued-certificates/${id}/retry`, {
    method: 'POST',
    body: JSON.stringify({ lmsId })
  });
};

// ----- Extension Requests -----

export const getExtensionRequests = async (lmsId) => {
  return authedRequest(`/extension-requests?lmsId=${encodeURIComponent(lmsId)}`);
};

export const reviewExtensionRequest = async (requestId, payload) => {
  return authedRequest(`/extension-requests/${requestId}/review`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

// ----- Media files -----

export const getMediaFiles = async (lmsId, fileType) => {
  const query = new URLSearchParams({ lmsId: String(lmsId) });

  if (fileType) {
    query.set('fileType', fileType);
  }

  return authedRequest(`/mediafiles?${query.toString()}`);
};

export const getMediaFile = async (lmsId, mediaFileId) => {
  return authedRequest(`/mediafiles/${mediaFileId}?lmsId=${encodeURIComponent(lmsId)}`);
};

// Short-lived signed URL to preview/open a protected media file (Decision 44).
export const getMediaPreviewUrl = async (lmsId, mediaFileId) => {
  return authedRequest(
    `/mediafiles/${mediaFileId}/preview-url?lmsId=${encodeURIComponent(lmsId)}`
  );
};

export const createMediaFile = async (payload) => {
  return authedRequest('/mediafiles', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const uploadMediaFile = async (lmsId, file, title, durationSeconds) => {
  const session = readSession();
  const token = session && session.token;
  const formData = new FormData();

  formData.append('lmsId', String(lmsId));
  formData.append('file', file);

  if (title) {
    formData.append('title', title);
  }
  if (durationSeconds != null) {
    formData.append('durationSeconds', String(durationSeconds));
  }

  const response = await fetch(`${API_BASE_URL}/mediafiles/upload`, {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: formData
  });

  const body = await response.json();

  if (!response.ok || !body.success) {
    throw new Error(body.message || 'Upload failed');
  }

  return body.data;
};

export const updateMediaFile = async (mediaFileId, payload) => {
  return authedRequest(`/mediafiles/${mediaFileId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
};

export const deleteMediaFile = async (lmsId, mediaFileId) => {
  return authedRequest(`/mediafiles/${mediaFileId}?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

// ----- Learning outcomes -----
// Standardized platform-wide (Bloom's taxonomy), seeded server-side. Read-only:
// admins reference them when tagging questions but cannot create/edit/delete.

export const getLearningOutcomes = async () => {
  return authedRequest('/learning-outcomes');
};

// ----- Questions -----

export const getQuestions = async (lmsId) => {
  return authedRequest(`/questions?lmsId=${encodeURIComponent(lmsId)}`);
};

export const createQuestion = async (payload) => {
  return authedRequest('/questions', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const updateQuestion = async (questionId, payload) => {
  return authedRequest(`/questions/${questionId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
};

export const deleteQuestion = async (lmsId, questionId) => {
  return authedRequest(`/questions/${questionId}?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

// ----- Quizzes -----

export const getQuizzes = async (lmsId) => {
  return authedRequest(`/quizzes?lmsId=${encodeURIComponent(lmsId)}`);
};

export const getQuiz = async (lmsId, quizId) => {
  return authedRequest(`/quizzes/${quizId}?lmsId=${encodeURIComponent(lmsId)}`);
};

export const createQuiz = async (payload) => {
  return authedRequest('/quizzes', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const updateQuiz = async (quizId, payload) => {
  return authedRequest(`/quizzes/${quizId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
};

export const addQuestionsToQuiz = async (quizId, payload) => {
  return authedRequest(`/quizzes/${quizId}/questions`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
};

export const removeQuestionFromQuiz = async (lmsId, quizId, questionId) => {
  return authedRequest(
    `/quizzes/${quizId}/questions/${questionId}?lmsId=${encodeURIComponent(lmsId)}`,
    { method: 'DELETE' }
  );
};

export const deleteQuiz = async (lmsId, quizId) => {
  return authedRequest(`/quizzes/${quizId}?lmsId=${encodeURIComponent(lmsId)}`, {
    method: 'DELETE'
  });
};

// Which course sections place this quiz (Decision 25 — reuse warning).
export const getQuizUsage = async (lmsId, quizId) => {
  return authedRequest(`/quizzes/${quizId}/usage?lmsId=${encodeURIComponent(lmsId)}`);
};

// ----- Quiz submissions / grading (Decision 23) -----

export const getQuizSubmissions = async (lmsId, { quizId, courseId, pendingOnly } = {}) => {
  const params = new URLSearchParams({ lmsId });
  if (quizId) params.set('quizId', quizId);
  if (courseId) params.set('courseId', courseId);
  if (pendingOnly) params.set('pending', 'true');
  return authedRequest(`/quiz-submissions?${params.toString()}`);
};

export const getQuizSubmission = async (lmsId, submissionId) => {
  return authedRequest(`/quiz-submissions/${submissionId}?lmsId=${encodeURIComponent(lmsId)}`);
};

export const overrideEssayGrade = async (lmsId, submissionId, questionId, { score, reason }) => {
  return authedRequest(`/quiz-submissions/${submissionId}/answers/${questionId}/grade`, {
    method: 'PATCH',
    body: JSON.stringify({ lmsId, score, reason })
  });
};
