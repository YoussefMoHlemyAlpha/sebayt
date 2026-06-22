const createError = require('http-errors');
const { requirePermission } = require('./accessService');
const { findTransactionsByLms } = require('../models/studentTransaction');
const { findMonetizationPlansByIds } = require('../models/monetizationPlan');
const { findCourseById } = require('../models/courseModel');

// Lazy-require to avoid circular dependencies.
const getBundle = () => require('../models/bundle');
const getCategory = () => require('../models/category');

/**
 * FR-32 — Transaction Logging & Analytics.
 *
 * Field mapping (FR concepts → studentTransaction fields):
 *   "Transaction ID"           → GatewayTransactionID
 *   "Asset Details (name)"     → resolved at read-time via monetizationPlanID → asset_type/asset_id
 *   "Total Value paid"         → amountSpent (+ Currency)
 *   "Monetization Plan applied"→ monetizationPlanID
 *   "Coupon Usage"             → Coupon_ID + DiscountApplied
 *   "Date and Time"            → DateandTime
 *   "Payment Gateway Name"     → GatewayType
 *
 * EXCEPTION (Constraint 1): Course has LMS_ID now (denormalized). For read-only
 * asset-name lookups, direct Course.findById(asset_id) is acceptable.
 */

/**
 * List transactions for an LMS with resolved asset names.
 */
const listTransactions = async (adminId, lmsId, options) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'view_transactions');

  const page = parseInt(options && options.page, 10) || 1;
  const limit = Math.min(parseInt(options && options.limit, 10) || 50, 100);

  const result = await findTransactionsByLms(lmsId, { page, limit });

  // Resolve asset names from monetization plans.
  const planIds = [...new Set(
    result.transactions
      .map((t) => t.monetizationPlanID)
      .filter(Boolean)
      .map(String)
  )];

  const plans = planIds.length > 0
    ? await findMonetizationPlansByIds(planIds)
    : [];

  const planMap = new Map(plans.map((p) => [String(p._id), p]));

  // Resolve asset names.
  const assetNameCache = new Map();
  for (const plan of plans) {
    const cacheKey = `${plan.asset_type}:${plan.asset_id}`;
    if (assetNameCache.has(cacheKey)) continue;

    try {
      const name = await resolveAssetName(plan.asset_type, plan.asset_id, lmsId);
      assetNameCache.set(cacheKey, name);
    } catch {
      assetNameCache.set(cacheKey, 'Unknown');
    }
  }

  const transactions = result.transactions.map((t) => {
    const plan = planMap.get(String(t.monetizationPlanID));
    let assetName = null;
    let assetType = null;
    let assetId = null;

    if (plan) {
      assetType = plan.asset_type;
      assetId = plan.asset_id;
      assetName = assetNameCache.get(`${plan.asset_type}:${plan.asset_id}`) || null;
    }

    return {
      id: t._id,
      gatewayTransactionId: t.GatewayTransactionID,
      studentId: t.Student_ID,
      monetizationPlanId: t.monetizationPlanID,
      assetType,
      assetId,
      assetName,
      amountSpent: t.amountSpent,
      currency: t.Currency,
      gatewayType: t.GatewayType,
      couponId: t.Coupon_ID,
      discountApplied: t.DiscountApplied,
      status: t.status || 'completed',
      refundOf: t.refundOf || null,
      dateAndTime: t.DateandTime,
      createdAt: t.createdAt
    };
  });

  return {
    transactions,
    total: result.total,
    page: result.page,
    limit: result.limit
  };
};

/**
 * Resolve asset name from asset_type + asset_id.
 * Does NOT duplicate the name into studentTransaction — resolved at read-time only.
 */
const resolveAssetName = async (assetType, assetId, lmsId) => {
  if (!assetId) {
    return assetType === 'Platform' ? 'Platform Access' : 'Unknown';
  }

  switch (assetType) {
    case 'Course': {
      const course = await findCourseById(lmsId, assetId);
      return course ? course.Title : 'Unknown Course';
    }
    case 'Bundle': {
      const Bundle = getBundle();
      const bundle = await Bundle.findById(assetId);
      return bundle ? bundle.Bundle_name : 'Unknown Bundle';
    }
    case 'Category': {
      const { Category } = getCategory();
      const category = await Category.findById(assetId);
      return category ? category.Category_Name : 'Unknown Category';
    }
    case 'Platform':
      return 'Platform Access';
    default:
      return 'Unknown';
  }
};

module.exports = {
  listTransactions
};
