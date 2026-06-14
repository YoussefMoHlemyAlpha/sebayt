const createError = require('http-errors');
const { requirePermission } = require('./accessService');
const {
  createExtensionRequest,
  findExtensionRequestsByLms,
  findExtensionRequestById,
  findPendingByEnrollment,
  updateExtensionRequestStatus
} = require('../models/extensionRequest');
const { findEnrollmentById, updateEnrollmentExpiresAt } = require('../models/enrollment');
const { findMonetizationPlanById } = require('../models/monetizationPlan');

/**
 * FR-16 — Extension Requests.
 *
 * Students submit a request to extend their enrollment expiration.
 * LMS Admins review and Approve or Disapprove.
 */

/**
 * Student submits an extension request.
 *
 * ELIGIBILITY CHECKS:
 * a) Enrollment.Expires_At must NOT be null (Lifetime → nothing to extend).
 * b) allow_extension_request: if Enrollment has a Monetization_Plan_ID, look up
 *    the plan's default_policy.allow_extension_request. If explicitly false, reject.
 *    If plan ID is null (manual enrollment) OR plan not found, DEFAULT to allowing.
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

  // Check b) — allow_extension_request.
  if (enrollment.Monetization_Plan_ID) {
    const plan = await findMonetizationPlanById(enrollment.Monetization_Plan_ID);
    // If plan exists and explicitly disallows extension requests, reject.
    if (plan && plan.default_policy && plan.default_policy.allow_extension_request === false) {
      throw createError(400, 'Extension requests are not allowed for this plan');
    }
    // If plan not found → default to allowing (treat as true).
  }
  // If Monetization_Plan_ID is null (manual enrollment) → default to allowing.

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

    // Update enrollment expiration.
    await updateEnrollmentExpiresAt(request.Enrollment_ID, new Date(newExpiresAt));

    // Update request status.
    const updated = await updateExtensionRequestStatus(requestId, {
      status: 'APPROVED',
      newExpiresAt: new Date(newExpiresAt),
      adminResponseNote
    });

    return serializeRequest(updated);
  }

  // DISAPPROVE — no enrollment change.
  const updated = await updateExtensionRequestStatus(requestId, {
    status: 'DISAPPROVED',
    adminResponseNote
  });

  return serializeRequest(updated);
};

/**
 * List all extension requests for an LMS (admin view).
 */
const listExtensionRequests = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_enrollments');

  const requests = await findExtensionRequestsByLms(lmsId);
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
  submitExtensionRequest,
  reviewExtensionRequest,
  listExtensionRequests
};
