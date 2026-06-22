const createError = require('http-errors');
const mongoose = require('mongoose');
const {
  createBundle,
  findBundlesByLMS,
  findBundleById,
  updateBundle,
  deleteBundle
} = require('../models/bundle');
const { findCoursesByIds } = require('../models/courseModel');
const { findLmsConfigurationById } = require('../models/lmsConfiguration');
const {
  findMonetizationPlansByAsset,
  deletePlansByAsset
} = require('../models/monetizationPlan');
const { isCommerceEnabled } = require('../utils/commerce');
const { getMembershipContext, requirePermission } = require('./accessService');

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

const serializeBundle = (bundle) => {
  if (!bundle) {
    return null;
  }

  return {
    id: bundle._id,
    lmsId: bundle.LMS_ID,
    name: bundle.Bundle_name,
    courseIds: (bundle.Courses || []).map((id) => String(id)),
    // Missing means a legacy bundle that was already public before lifecycle
    // support existed.
    status: bundle.status || 'Published',
    publishedAt: bundle.Published_at || null
  };
};

// Validate the payload: a name and a set of course ids that all belong to the LMS.
const buildBundlePayload = async (lmsId, payload) => {
  const name = String((payload && payload.name) || '').trim();

  if (!name) {
    throw createError(400, 'Bundle name is required');
  }

  const courseIds = Array.isArray(payload.courseIds) ? payload.courseIds : [];
  courseIds.forEach((id) => assertValidObjectId(id, 'Course id'));

  if (courseIds.length > 0) {
    const courses = await findCoursesByIds(lmsId, courseIds);
    if (courses.length !== new Set(courseIds.map(String)).size) {
      throw createError(400, 'One or more courses do not belong to this LMS');
    }
  }

  return { Bundle_name: name, Courses: courseIds };
};

const listBundles = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await getMembershipContext(adminId, lmsId);
  const bundles = await findBundlesByLMS(lmsId);

  return bundles.map(serializeBundle);
};

const getBundle = async (adminId, lmsId, bundleId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(bundleId, 'Bundle id');
  await getMembershipContext(adminId, lmsId);

  const bundle = await findBundleById(lmsId, bundleId);

  if (!bundle) {
    throw createError(404, 'Bundle was not found');
  }

  return serializeBundle(bundle);
};

const createBundleForLms = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_courses');
  const bundleData = await buildBundlePayload(lmsId, payload);

  const bundle = await createBundle({ LMS_ID: lmsId, status: 'Draft', ...bundleData });

  return serializeBundle(bundle);
};

const updateBundleForLms = async (adminId, lmsId, bundleId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(bundleId, 'Bundle id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const existing = await findBundleById(lmsId, bundleId);
  if (!existing) {
    throw createError(404, 'Bundle was not found');
  }

  const bundleData = await buildBundlePayload(lmsId, payload);
  const updated = await updateBundle(lmsId, bundleId, bundleData);

  return serializeBundle(updated);
};

const BUNDLE_STATUSES = ['Draft', 'Published', 'Archived'];

const getBundlePublishChecks = async (lmsId, bundle) => {
  const checks = [];
  const courseIds = (bundle.Courses || []).map(String);

  checks.push({
    key: 'courses',
    label: 'Includes at least one course',
    ok: courseIds.length > 0,
    message: courseIds.length > 0 ? '' : 'Add at least one course to the bundle'
  });

  if (courseIds.length > 0) {
    const courses = await findCoursesByIds(lmsId, courseIds);
    const unpublished = courses.filter((course) => (course.status || 'Draft') !== 'Published');
    checks.push({
      key: 'published-courses',
      label: 'Every included course is published',
      ok: courses.length === courseIds.length && unpublished.length === 0,
      message:
        courses.length !== courseIds.length
          ? 'One or more included courses no longer exist'
          : unpublished.length > 0
            ? `Publish these courses first: ${unpublished.map((course) => course.Title).join(', ')}`
            : ''
    });
  }

  const lms = await findLmsConfigurationById(lmsId);
  if (isCommerceEnabled(lms)) {
    const plans = await findMonetizationPlansByAsset(lmsId, 'Bundle', bundle._id);
    checks.push({
      key: 'plan',
      label: 'Has an active bundle pricing plan',
      ok: plans.length > 0,
      message: plans.length > 0 ? '' : 'Add a bundle pricing plan before publishing'
    });
  }

  return checks;
};

const getBundlePublishStatus = async (adminId, lmsId, bundleId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(bundleId, 'Bundle id');
  await getMembershipContext(adminId, lmsId);

  const bundle = await findBundleById(lmsId, bundleId);
  if (!bundle) {
    throw createError(404, 'Bundle was not found');
  }

  const checks = await getBundlePublishChecks(lmsId, bundle);
  return {
    status: bundle.status || 'Published',
    checks,
    publishable: checks.every((check) => check.ok)
  };
};

const getBundlePricingCoverage = async (adminId, lmsId, bundleId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(bundleId, 'Bundle id');
  await getMembershipContext(adminId, lmsId);

  const [bundle, lms] = await Promise.all([
    findBundleById(lmsId, bundleId),
    findLmsConfigurationById(lmsId)
  ]);
  if (!bundle) {
    throw createError(404, 'Bundle was not found');
  }
  if (!isCommerceEnabled(lms)) {
    return { commerceEnabled: false, plans: [] };
  }

  const plans = await findMonetizationPlansByAsset(lmsId, 'Bundle', bundleId);
  return {
    commerceEnabled: true,
    plans: plans.map((plan) => ({
      id: plan._id,
      assetType: plan.asset_type,
      assetId: plan.asset_id,
      monetizationType: plan.monetization_type,
      price: plan.price,
      name: plan.name || null,
      defaultPolicy: plan.default_policy || null,
      archived: Boolean(plan.archived)
    }))
  };
};

const setBundleStatus = async (adminId, lmsId, bundleId, nextStatus) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(bundleId, 'Bundle id');
  if (!BUNDLE_STATUSES.includes(nextStatus)) {
    throw createError(400, 'Invalid bundle status');
  }

  await requirePermission(adminId, lmsId, 'manage_courses');
  const bundle = await findBundleById(lmsId, bundleId);
  if (!bundle) {
    throw createError(404, 'Bundle was not found');
  }

  if (nextStatus === 'Published') {
    const checks = await getBundlePublishChecks(lmsId, bundle);
    if (checks.some((check) => !check.ok)) {
      throw createError(422, 'Bundle does not meet the publishing requirements', { checks });
    }
  }

  const patch = { status: nextStatus };
  if (nextStatus === 'Published' && bundle.status !== 'Published') {
    patch.Published_at = new Date();
  }

  const updated = await updateBundle(lmsId, bundleId, patch);
  return serializeBundle(updated);
};

const deleteBundleForLms = async (adminId, lmsId, bundleId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(bundleId, 'Bundle id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const existing = await findBundleById(lmsId, bundleId);
  if (!existing) {
    throw createError(404, 'Bundle was not found');
  }
  if ((existing.status || 'Published') !== 'Draft') {
    throw createError(409, 'Only Draft bundles can be deleted — archive this bundle instead');
  }

  const deleted = await deleteBundle(lmsId, bundleId);
  if (!deleted) {
    throw createError(404, 'Bundle was not found');
  }
  await deletePlansByAsset(lmsId, 'Bundle', bundleId);

  return { id: deleted._id };
};

module.exports = {
  listBundles,
  getBundle,
  createBundleForLms,
  updateBundleForLms,
  getBundlePublishStatus,
  getBundlePricingCoverage,
  setBundleStatus,
  deleteBundleForLms
};
