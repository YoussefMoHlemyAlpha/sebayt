const createError = require('http-errors');
const { requirePermission } = require('./accessService');
const {
  createMonetizationPlan: createPlan,
  findMonetizationPlansByLms,
  findMonetizationPlanById,
  updateMonetizationPlanById
} = require('../models/monetizationPlan');
const { findCourseById } = require('../models/courseModel');

// Lazy-require to avoid circular dependencies — these models export plain objects.
const getBundle = () => require('../models/bundle');
const getCategory = () => require('../models/category');

const VALID_ASSET_TYPES = ['Course', 'Bundle', 'Category', 'Platform'];
const VALID_MONETIZATION_TYPES = ['ONE_TIME', 'SUBSCRIPTION', 'MANUAL_ONLY'];
const VALID_POLICY_TYPES = ['LIFETIME', 'EXPIRES_AFTER_X', 'ENDS_ON_DATE'];

/**
 * FR-15 — Resolve the Expires_At date for a new enrollment based on the
 * monetization plan's default_policy.
 *
 * IMPORTANT: Expires_At is a resolved SNAPSHOT at enrollment time. Later edits
 * to the plan's default_policy must NOT retroactively affect existing enrollments.
 *
 * @param {object|null} plan - MonetizationPlan document (may be null for manual enrollment).
 * @param {Date} enrollDate - The enrollment date (typically Date.now()).
 * @returns {Date|null} The resolved expiration date, or null for lifetime access.
 */
const resolveExpiresAt = (plan, enrollDate) => {
  if (!plan || !plan.default_policy || !plan.default_policy.type) {
    // No policy → treat as lifetime.
    return null;
  }

  const policy = plan.default_policy;

  switch (policy.type) {
    case 'LIFETIME':
      return null;

    case 'EXPIRES_AFTER_X': {
      if (!policy.duration_days || policy.duration_days <= 0) {
        return null;
      }
      const expires = new Date(enrollDate);
      expires.setUTCDate(expires.getUTCDate() + policy.duration_days);
      return expires;
    }

    case 'ENDS_ON_DATE': {
      // Snapshot the fixed_end_date onto the enrollment.
      return policy.fixed_end_date ? new Date(policy.fixed_end_date) : null;
    }

    default:
      return null;
  }
};

/**
 * Verify that an asset exists and belongs to the given LMS.
 * Course ownership: uses Course.LMS_ID directly (denormalized field).
 */
const verifyAssetOwnership = async (assetType, assetId, lmsId) => {
  switch (assetType) {
    case 'Platform':
      // Platform plans are LMS-wide; no specific asset to verify.
      return;

    case 'Course': {
      const course = await findCourseById(lmsId, assetId);
      if (!course) {
        throw createError(404, 'Course not found');
      }
      if (String(course.LMS_ID) !== String(lmsId)) {
        throw createError(403, 'Course does not belong to this LMS');
      }
      return;
    }

    case 'Bundle': {
      const Bundle = getBundle();
      const bundle = await Bundle.findById(assetId);
      if (!bundle) {
        throw createError(404, 'Bundle not found');
      }
      if (String(bundle.LMS_ID) !== String(lmsId)) {
        throw createError(403, 'Bundle does not belong to this LMS');
      }
      return;
    }

    case 'Category': {
      const Category = getCategory();
      const category = await Category.findById(assetId);
      if (!category) {
        throw createError(404, 'Category not found');
      }
      if (String(category.LMS_ID) !== String(lmsId)) {
        throw createError(403, 'Category does not belong to this LMS');
      }
      return;
    }

    default:
      throw createError(400, `Invalid asset_type: ${assetType}`);
  }
};

/**
 * Op 8.9.5.1 — Create a monetization plan.
 */
const createMonetizationPlan = async (adminId, lmsId, data) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_payments');

  const payload = data || {};
  const assetType = payload.asset_type;
  const assetId = payload.asset_id || null;
  const monetizationType = payload.monetization_type;
  const price = payload.price;
  const defaultPolicy = payload.default_policy || null;

  // Validate asset_type.
  if (!VALID_ASSET_TYPES.includes(assetType)) {
    throw createError(400, `asset_type must be one of: ${VALID_ASSET_TYPES.join(', ')}`);
  }

  // Platform plans do not require an asset_id.
  if (assetType !== 'Platform' && !assetId) {
    throw createError(400, 'asset_id is required for non-Platform plans');
  }

  // Validate monetization_type.
  if (!VALID_MONETIZATION_TYPES.includes(monetizationType)) {
    throw createError(400, `monetization_type must be one of: ${VALID_MONETIZATION_TYPES.join(', ')}`);
  }

  // Price follows decimal convention (e.g. 49.99). Must be >= 0.
  if (typeof price !== 'number' || price < 0) {
    throw createError(400, 'price must be a non-negative number');
  }

  // default_policy is required for ONE_TIME and MANUAL_ONLY. For SUBSCRIPTION it
  // is optional but, when present, defines the fixed term of timed access
  // (Decision 8 — "subscriptions" are sold as fixed-term access, not auto-renew).
  if (monetizationType !== 'SUBSCRIPTION') {
    validatePolicy(defaultPolicy, true);
  } else if (defaultPolicy && defaultPolicy.type) {
    validatePolicy(defaultPolicy, true);
  }

  // Verify asset ownership.
  if (assetType !== 'Platform') {
    await verifyAssetOwnership(assetType, assetId, lmsId);
  }

  const plan = await createPlan({
    LMS_ID: lmsId,
    asset_type: assetType,
    asset_id: assetType === 'Platform' ? null : assetId,
    monetization_type: monetizationType,
    price,
    name: payload.name ? String(payload.name).trim().slice(0, 80) : null,
    default_policy: defaultPolicy && defaultPolicy.type ? defaultPolicy : null,
    archived: false
  });

  return serializePlan(plan);
};

// Validate a default_policy object. `required` controls whether a missing policy
// is an error.
const validatePolicy = (defaultPolicy, required) => {
  if (!defaultPolicy || !defaultPolicy.type) {
    if (required) {
      throw createError(400, 'default_policy with a type is required for this plan');
    }
    return;
  }
  if (!VALID_POLICY_TYPES.includes(defaultPolicy.type)) {
    throw createError(400, `default_policy.type must be one of: ${VALID_POLICY_TYPES.join(', ')}`);
  }
  if (defaultPolicy.type === 'EXPIRES_AFTER_X' && (!defaultPolicy.duration_days || defaultPolicy.duration_days <= 0)) {
    throw createError(400, 'duration_days must be a positive number for EXPIRES_AFTER_X policy');
  }
  if (defaultPolicy.type === 'ENDS_ON_DATE' && !defaultPolicy.fixed_end_date) {
    throw createError(400, 'fixed_end_date is required for ENDS_ON_DATE policy');
  }
};

/**
 * Decision 12 — Edit a plan's price/policy/name. Edits affect FUTURE purchases
 * only (existing access is already snapshotted at enrollment time). The asset a
 * plan is attached to is immutable; archived plans cannot be edited back to life
 * through here (use unarchive). asset_type/asset_id are NOT changed.
 */
const updateMonetizationPlan = async (adminId, lmsId, planId, data) => {
  if (!lmsId || !planId) {
    throw createError(400, 'lmsId and planId are required');
  }

  await requirePermission(adminId, lmsId, 'manage_payments');

  const plan = await findMonetizationPlanById(planId);
  if (!plan || String(plan.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Monetization plan not found');
  }

  const payload = data || {};
  const update = {};

  if (payload.price !== undefined) {
    if (typeof payload.price !== 'number' || payload.price < 0) {
      throw createError(400, 'price must be a non-negative number');
    }
    update.price = payload.price;
  }

  if (payload.monetization_type !== undefined) {
    if (!VALID_MONETIZATION_TYPES.includes(payload.monetization_type)) {
      throw createError(400, `monetization_type must be one of: ${VALID_MONETIZATION_TYPES.join(', ')}`);
    }
    update.monetization_type = payload.monetization_type;
  }

  if (payload.default_policy !== undefined) {
    const targetType = update.monetization_type || plan.monetization_type;
    validatePolicy(payload.default_policy, targetType !== 'SUBSCRIPTION');
    update.default_policy = payload.default_policy && payload.default_policy.type ? payload.default_policy : null;
  }

  if (payload.name !== undefined) {
    update.name = payload.name ? String(payload.name).trim().slice(0, 80) : null;
  }

  const updated = await updateMonetizationPlanById(planId, update);
  return serializePlan(updated);
};

/**
 * Decision 12 — Archive (soft-delete) a plan: hidden from storefront + rejected
 * at checkout, retained for history. `archived: false` un-archives.
 */
const archiveMonetizationPlan = async (adminId, lmsId, planId, archived = true) => {
  if (!lmsId || !planId) {
    throw createError(400, 'lmsId and planId are required');
  }

  await requirePermission(adminId, lmsId, 'manage_payments');

  const plan = await findMonetizationPlanById(planId);
  if (!plan || String(plan.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Monetization plan not found');
  }

  const updated = await updateMonetizationPlanById(planId, { archived: Boolean(archived) });
  return serializePlan(updated);
};

/**
 * List all monetization plans for an LMS.
 */
const listMonetizationPlans = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_payments');

  const plans = await findMonetizationPlansByLms(lmsId);
  return plans.map(serializePlan);
};

/**
 * Get a single monetization plan.
 */
const getMonetizationPlan = async (adminId, lmsId, planId) => {
  if (!lmsId || !planId) {
    throw createError(400, 'lmsId and planId are required');
  }

  await requirePermission(adminId, lmsId, 'manage_payments');

  const plan = await findMonetizationPlanById(planId);
  if (!plan || String(plan.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Monetization plan not found');
  }

  return serializePlan(plan);
};

const serializePlan = (plan) => ({
  id: plan._id,
  lmsId: plan.LMS_ID,
  assetType: plan.asset_type,
  assetId: plan.asset_id,
  monetizationType: plan.monetization_type,
  price: plan.price,
  name: plan.name || null,
  archived: Boolean(plan.archived),
  defaultPolicy: plan.default_policy || null,
  createdAt: plan.createdAt,
  updatedAt: plan.updatedAt
});

module.exports = {
  createMonetizationPlan,
  listMonetizationPlans,
  getMonetizationPlan,
  updateMonetizationPlan,
  archiveMonetizationPlan,
  resolveExpiresAt,
  verifyAssetOwnership,
  serializePlan
};
