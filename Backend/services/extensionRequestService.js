const createError = require('http-errors');
const { requirePermission } = require('./accessService');
const {
  createExtensionRequest,
  findExtensionRequestsByLms,
  findExtensionRequestsByStudent,
  findExtensionRequestById,
  findPendingByEnrollment,
  findLatestByEnrollment,
  updateExtensionRequestStatus
} = require('../models/extensionRequest');
const { findEnrollmentById, updateEnrollmentExpiresAt } = require('../models/enrollment');
const { findMonetizationPlanById } = require('../models/monetizationPlan');
const { findStudentById } = require('../models/student');
const { findCourseById } = require('../models/courseModel');
const { findBundleById } = require('../models/bundle');
const { findCategoryById } = require('../models/category');
const { notifyAdmins, tryNotifyStudent } = require('./notificationService');

/**
 * FR-16 / Decision 14 — Extension Requests.
 *
 * Students submit a request to extend their enrollment expiration, only within
 * an eligibility window around expiry. LMS Admins review and Approve (setting an
 * explicit new expiry) or Disapprove.
 */

// Retained for access-expiry messaging/tests. Extension submission itself is
// available throughout an eligible fixed-term enrollment, per the course-page
// product requirement.
const EXTENSION_EXPIRING_SOON_DAYS = 14;
const EXTENSION_EXPIRED_GRACE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

// Pure helper (unit-tested): returns { eligible, reason } for a given expiry.
const checkExtensionWindow = (expiresAt, now = Date.now()) => {
  if (!expiresAt) {
    return { eligible: false, reason: 'lifetime' };
  }
  const msUntilExpiry = new Date(expiresAt).getTime() - now;
  if (msUntilExpiry > EXTENSION_EXPIRING_SOON_DAYS * DAY_MS) {
    return { eligible: false, reason: 'too_early' };
  }
  if (msUntilExpiry < -EXTENSION_EXPIRED_GRACE_DAYS * DAY_MS) {
    return { eligible: false, reason: 'window_closed' };
  }
  return { eligible: true, reason: null };
};

const extensionReasonMessage = (reason) => {
  if (reason === 'too_early') {
    return `Extension requests open within ${EXTENSION_EXPIRING_SOON_DAYS} days of expiry`;
  }
  if (reason === 'window_closed') {
    return `The extension window closed ${EXTENSION_EXPIRED_GRACE_DAYS} days after expiry`;
  }
  if (reason === 'subscription') {
    return 'Subscription access is not eligible for extension requests';
  }
  if (reason === 'not_allowed') {
    return 'Extension requests are not allowed for this plan';
  }
  if (reason === 'missing_plan') {
    return 'This enrollment is not linked to an eligible monetization plan';
  }
  return 'This enrollment is not eligible for an extension request';
};

/**
 * Student-facing extension state for one enrollment. Requests are limited to
 * purchased, fixed-term, non-subscription plans that explicitly opted in.
 */
const getEnrollmentExtensionContext = async (studentId, lmsId, enrollment) => {
  if (!enrollment || String(enrollment.Student_ID) !== String(studentId)) {
    return null;
  }
  if (String(enrollment.LMS_ID) !== String(lmsId) || !enrollment.Expires_At) {
    return null;
  }
  if (!enrollment.Monetization_Plan_ID) {
    return null;
  }

  const plan = await findMonetizationPlanById(enrollment.Monetization_Plan_ID);
  if (!plan || String(plan.LMS_ID) !== String(lmsId)) {
    return null;
  }
  if (plan.monetization_type === 'SUBSCRIPTION') {
    return null;
  }
  if (!plan.default_policy || plan.default_policy.allow_extension_request !== true) {
    return null;
  }

  const [pendingRequest, latestRequest] = await Promise.all([
    findPendingByEnrollment(enrollment._id),
    findLatestByEnrollment(enrollment._id)
  ]);
  return {
    enabled: true,
    enrollmentId: String(enrollment._id),
    expiresAt: enrollment.Expires_At,
    expired: new Date(enrollment.Expires_At).getTime() <= Date.now(),
    canRequest: !pendingRequest,
    reason: pendingRequest ? 'pending' : null,
    availableFrom: null,
    pendingRequest: pendingRequest ? serializeRequest(pendingRequest) : null,
    latestRequest: latestRequest ? serializeRequest(latestRequest) : null
  };
};

const resolveAssetName = async (lmsId, assetType, assetId) => {
  if (assetType === 'Platform') return 'Platform access';
  if (!assetId) return 'Unknown';
  try {
    if (assetType === 'Course') {
      const c = await findCourseById(lmsId, assetId);
      return c ? c.Title : 'Unknown course';
    }
    if (assetType === 'Bundle') {
      const b = await findBundleById(lmsId, assetId);
      return b ? b.Bundle_name : 'Unknown bundle';
    }
    if (assetType === 'Category') {
      const cat = await findCategoryById(lmsId, assetId);
      return cat ? cat.Category_Name : 'Unknown category';
    }
  } catch {
    return 'Unknown';
  }
  return 'Unknown';
};

/**
 * Student submits an extension request.
 *
 * ELIGIBILITY CHECKS:
 * a) Enrollment.Expires_At must NOT be null (Lifetime → nothing to extend).
 * b) The enrollment must belong to a non-subscription monetization plan whose
 *    default policy explicitly enables allow_extension_request.
 */
const submitExtensionRequest = async (studentId, lmsId, data) => {
  const payload = data || {};
  const enrollmentId = payload.enrollmentId;
  const message = String(payload.message || '').trim();

  if (!enrollmentId) {
    throw createError(400, 'enrollmentId is required');
  }

  if (!message) {
    throw createError(400, 'A message explaining your reason is required');
  }
  if (message.length > 1000) {
    throw createError(400, 'The extension reason must be 1000 characters or fewer');
  }

  // Verify enrollment belongs to this student + LMS.
  const enrollment = await findEnrollmentById(enrollmentId);
  if (!enrollment) {
    throw createError(404, 'Enrollment not found');
  }
  if (String(enrollment.Student_ID) !== String(studentId)) {
    throw createError(403, 'This enrollment does not belong to you');
  }
  if (String(enrollment.LMS_ID) !== String(lmsId)) {
    throw createError(403, 'This enrollment does not belong to your LMS');
  }

  // Check a) — Expires_At must NOT be null (Lifetime access has nothing to extend).
  if (enrollment.Expires_At === null || enrollment.Expires_At === undefined) {
    throw createError(400, 'This enrollment has lifetime access — there is nothing to extend');
  }

  // Check b) — purchased, fixed-term, non-subscription plan with explicit opt-in.
  if (!enrollment.Monetization_Plan_ID) {
    throw createError(400, extensionReasonMessage('missing_plan'));
  }
  const plan = await findMonetizationPlanById(enrollment.Monetization_Plan_ID);
  if (!plan || String(plan.LMS_ID) !== String(lmsId)) {
    throw createError(400, extensionReasonMessage('missing_plan'));
  }
  if (plan.monetization_type === 'SUBSCRIPTION') {
    throw createError(400, extensionReasonMessage('subscription'));
  }
  if (!plan.default_policy || plan.default_policy.allow_extension_request !== true) {
    throw createError(400, extensionReasonMessage('not_allowed'));
  }

  // Check for an existing pending request on this enrollment.
  const existingPending = await findPendingByEnrollment(enrollmentId);
  if (existingPending) {
    throw createError(409, 'You already have a pending extension request for this enrollment');
  }

  const request = await createExtensionRequest({
    LMS_ID: lmsId,
    Student_ID: studentId,
    Enrollment_ID: enrollmentId,
    message,
    status: 'PENDING'
  });

  // Notify admins (best-effort — never block the request on a notification failure).
  try {
    const student = await findStudentById(studentId);
    const assetName = await resolveAssetName(lmsId, enrollment.asset_type, enrollment.asset_id);
    const studentName = (student && student.name) || 'A student';
    await notifyAdmins(lmsId, {
      type: 'extension_request',
      title: 'Extension request',
      message: `${studentName} requested an extension for ${assetName}.`,
      data: {
        requestId: String(request._id),
        studentId: String(studentId),
        enrollmentId: String(enrollmentId),
        assetType: enrollment.asset_type,
        assetId: enrollment.asset_id ? String(enrollment.asset_id) : null,
        expiresAt: enrollment.Expires_At,
        link: '/dashboard/extension-requests'
      }
    });
  } catch {
    // non-critical
  }

  return serializeRequest(request);
};

/**
 * Admin reviews an extension request (approve or disapprove).
 *
 * On approval: admin specifies newExpiresAt → Enrollment.Expires_At is updated.
 * On disapproval: status is set to DISAPPROVED, no enrollment change.
 * No auto-approval.
 */
const reviewExtensionRequest = async (adminId, lmsId, data) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_enrollments');

  const payload = data || {};
  const requestId = payload.requestId;
  const action = payload.action; // 'APPROVE' or 'DISAPPROVE'
  const newExpiresAt = payload.newExpiresAt;
  const adminResponseNote = payload.adminResponseNote || '';

  if (!requestId) {
    throw createError(400, 'requestId is required');
  }

  if (!['APPROVE', 'DISAPPROVE'].includes(action)) {
    throw createError(400, 'action must be "APPROVE" or "DISAPPROVE"');
  }

  const request = await findExtensionRequestById(requestId);
  if (!request) {
    throw createError(404, 'Extension request not found');
  }
  if (String(request.LMS_ID) !== String(lmsId)) {
    throw createError(403, 'This request does not belong to your LMS');
  }
  if (request.status !== 'PENDING') {
    throw createError(409, 'This request has already been reviewed');
  }

  if (action === 'APPROVE') {
    if (!newExpiresAt) {
      throw createError(400, 'newExpiresAt is required when approving');
    }

    const enrollment = await findEnrollmentById(request.Enrollment_ID);
    if (!enrollment || String(enrollment.LMS_ID) !== String(lmsId)) {
      throw createError(404, 'Enrollment not found');
    }
    const parsedExpiry = new Date(newExpiresAt);
    const minimumExpiry = Math.max(
      Date.now(),
      enrollment.Expires_At ? new Date(enrollment.Expires_At).getTime() : 0
    );
    if (Number.isNaN(parsedExpiry.getTime()) || parsedExpiry.getTime() <= minimumExpiry) {
      throw createError(400, 'The new expiry must be later than the current expiry and today');
    }

    // Update enrollment expiration.
    await updateEnrollmentExpiresAt(request.Enrollment_ID, parsedExpiry);

    // Update request status.
    const updated = await updateExtensionRequestStatus(requestId, {
      status: 'APPROVED',
      newExpiresAt: parsedExpiry,
      adminResponseNote
    });

    // Notify the student of the decision (Decision 42 — "Extension approved/denied → Student").
    await tryNotifyStudent({
      recipientStudentId: request.Student_ID,
      lmsId,
      type: 'extension_reviewed',
      title: 'Extension approved',
      message: `Your extension request was approved. New access ends ${parsedExpiry.toLocaleDateString()}.`,
      data: {
        requestId: String(request._id),
        enrollmentId: String(request.Enrollment_ID),
        status: 'APPROVED',
        newExpiresAt: parsedExpiry,
        link: '/learn'
      }
    });

    return serializeRequest(updated);
  }

  // DISAPPROVE — no enrollment change.
  const updated = await updateExtensionRequestStatus(requestId, {
    status: 'DISAPPROVED',
    adminResponseNote
  });

  await tryNotifyStudent({
    recipientStudentId: request.Student_ID,
    lmsId,
    type: 'extension_reviewed',
    title: 'Extension declined',
    message: adminResponseNote
      ? `Your extension request was declined: ${adminResponseNote}`
      : 'Your extension request was declined.',
    data: {
      requestId: String(request._id),
      enrollmentId: String(request.Enrollment_ID),
      status: 'DISAPPROVED',
      link: '/learn'
    }
  });

  return serializeRequest(updated);
};

/**
 * List all extension requests for an LMS (admin review queue), enriched with
 * student name, asset, and the enrollment's current expiry.
 */
const listExtensionRequests = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_enrollments');

  const requests = await findExtensionRequestsByLms(lmsId);

  return Promise.all(
    requests.map(async (request) => {
      const base = serializeRequest(request);
      const [student, enrollment] = await Promise.all([
        findStudentById(request.Student_ID).catch(() => null),
        findEnrollmentById(request.Enrollment_ID).catch(() => null)
      ]);
      let assetName = null;
      let currentExpiresAt = null;
      if (enrollment) {
        currentExpiresAt = enrollment.Expires_At || null;
        assetName = await resolveAssetName(lmsId, enrollment.asset_type, enrollment.asset_id);
      }
      return {
        ...base,
        studentName: student ? student.name : null,
        studentEmail: student ? student.email : null,
        assetType: enrollment ? enrollment.asset_type : null,
        assetName,
        currentExpiresAt
      };
    })
  );
};

/**
 * List a student's own extension requests (status visibility — Decision 14).
 */
const listStudentExtensionRequests = async (lmsId, studentId) => {
  const requests = await findExtensionRequestsByStudent(lmsId, studentId);
  return requests.map(serializeRequest);
};

const serializeRequest = (request) => ({
  id: request._id,
  lmsId: request.LMS_ID,
  studentId: request.Student_ID,
  enrollmentId: request.Enrollment_ID,
  message: request.message,
  status: request.status,
  adminResponseNote: request.adminResponseNote || null,
  newExpiresAt: request.newExpiresAt || null,
  createdAt: request.createdAt,
  updatedAt: request.updatedAt
});

module.exports = {
  checkExtensionWindow,
  EXTENSION_EXPIRING_SOON_DAYS,
  EXTENSION_EXPIRED_GRACE_DAYS,
  getEnrollmentExtensionContext,
  submitExtensionRequest,
  reviewExtensionRequest,
  listExtensionRequests,
  listStudentExtensionRequests
};
