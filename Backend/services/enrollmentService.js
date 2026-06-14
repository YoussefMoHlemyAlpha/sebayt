const createError = require('http-errors');
const { requirePermission } = require('./accessService');
const { createEnrollment, findEnrollmentsByLms } = require('../models/enrollment');
const { verifyAssetOwnership } = require('./commerceService');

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

  const enrollment = await createEnrollment({
    LMS_ID: lmsId,
    Student_ID: studentId,
    Date_Of_Enrollment: new Date(),
    Monetization_Plan_ID: null, // No plan — manual enrollment
    asset_type: assetType,
    asset_id: assetType === 'Platform' ? null : assetId,
    Expires_At: expiresAt ? new Date(expiresAt) : null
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
  manualEnroll,
  listEnrollments,
  serializeEnrollment
};
