const createError = require('http-errors');
const { requirePermission } = require('./accessService');
const { createEnrollment, findEnrollmentsByLms } = require('../models/enrollment');
const { verifyAssetOwnership, resolveExpiresAt } = require('./commerceService');
const { tryNotifyStudent } = require('./notificationService');

/**
 * Shared core logic for building and saving an Enrollment document.
 * Handles the calculation of Expires_At across all branches and creating the document.
 * 
 * @param {string} studentId
 * @param {string} lmsId
 * @param {string} assetType
 * @param {string} assetId
 * @param {object|null} plan - monetizationPlan (null for manual enrollments)
 * @param {Date|null} manualExpiresAt - optional explicit expiration date
 * @param {string} source - e.g. 'manual', 'webhook', 'sandbox_checkout'
 */
const buildAndCreateEnrollment = async (studentId, lmsId, assetType, assetId, plan, manualExpiresAt, source) => {
  const now = new Date();
  let expiresAt;

  if (plan) {
    // Decision 8 — "subscriptions" are sold as fixed-term timed access. A plan's
    // expiry is always derived from its default_policy snapshot (EXPIRES_AFTER_X /
    // ENDS_ON_DATE / LIFETIME); a policy-less plan resolves to lifetime (null).
    expiresAt = resolveExpiresAt(plan, now);
  } else {
    expiresAt = manualExpiresAt ? new Date(manualExpiresAt) : null;
  }

  const enrollment = await createEnrollment({
    LMS_ID: lmsId,
    Student_ID: studentId,
    Date_Of_Enrollment: now,
    Monetization_Plan_ID: plan ? plan._id : null,
    asset_type: assetType,
    asset_id: assetType === 'Platform' ? null : assetId,
    Expires_At: expiresAt
  });

  return enrollment;
};

/**
 * FR-19 — Manual Enrollment (Non-Commerce Support).
 *
 * Admin enrolls a student into a Course, Bundle, Category, or Platform
 * directly, bypassing checkout.
 *
 * Creates an Enrollment with Monetization_Plan_ID = null.
 * NO studentTransaction document is created (no payment occurred).
 */
const manualEnroll = async (adminId, lmsId, data) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_enrollments');

  const payload = data || {};
  const studentId = payload.studentId;
  const assetType = payload.asset_type;
  const assetId = payload.asset_id || null;
  // Admin sets a specific Expires_At date OR null for Lifetime.
  const expiresAt = payload.expiresAt !== undefined ? payload.expiresAt : null;

  if (!studentId) {
    throw createError(400, 'studentId is required');
  }

  if (!assetType) {
    throw createError(400, 'asset_type is required');
  }

  const validAssetTypes = ['Course', 'Bundle', 'Category', 'Platform'];
  if (!validAssetTypes.includes(assetType)) {
    throw createError(400, `asset_type must be one of: ${validAssetTypes.join(', ')}`);
  }

  if (assetType !== 'Platform' && !assetId) {
    throw createError(400, 'asset_id is required for non-Platform enrollments');
  }

  // Verify asset ownership.
  if (assetType !== 'Platform') {
    await verifyAssetOwnership(assetType, assetId, lmsId);
  }

  const enrollment = await buildAndCreateEnrollment(
    studentId,
    lmsId,
    assetType,
    assetId,
    null,
    expiresAt,
    'manual'
  );

  // Notify the student they were granted access (Decision 42 — "Manual enrollment → Student").
  const accessLabel = assetType === 'Platform' ? 'platform access' : `a ${assetType.toLowerCase()}`;
  await tryNotifyStudent({
    recipientStudentId: studentId,
    lmsId,
    type: 'manual_enrollment',
    title: 'New access granted',
    message: `You've been enrolled in ${accessLabel}.${enrollment.Expires_At ? '' : ' This is lifetime access.'}`,
    data: {
      enrollmentId: String(enrollment._id),
      assetType,
      assetId: assetId ? String(assetId) : null,
      expiresAt: enrollment.Expires_At,
      link: '/learn'
    }
  });

  return serializeEnrollment(enrollment);
};

/**
 * List all enrollments for an LMS.
 */
const listEnrollments = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_enrollments');

  const enrollments = await findEnrollmentsByLms(lmsId);
  return enrollments.map(serializeEnrollment);
};

const serializeEnrollment = (enrollment) => ({
  id: enrollment._id,
  lmsId: enrollment.LMS_ID,
  studentId: enrollment.Student_ID,
  dateOfEnrollment: enrollment.Date_Of_Enrollment,
  monetizationPlanId: enrollment.Monetization_Plan_ID,
  expiresAt: enrollment.Expires_At,
  assetType: enrollment.asset_type,
  assetId: enrollment.asset_id,
  createdAt: enrollment.createdAt
});

module.exports = {
  buildAndCreateEnrollment,
  manualEnroll,
  listEnrollments,
  serializeEnrollment
};
