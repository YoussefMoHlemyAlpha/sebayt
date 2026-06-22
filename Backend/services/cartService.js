/**
 * Server-persisted cart service (Feature 1, Decision 3).
 *
 * The cart stores ONLY plan references; every price, asset detail, and buy
 * eligibility is re-resolved here at read time so a stale row can never be
 * trusted. Commerce-disabled tenants (Decision 1) reject all mutations.
 */

const createError = require('http-errors');
const { findLmsConfigurationById } = require('../models/lmsConfiguration');
const {
  findCartByStudent,
  upsertCartItem,
  removeCartItem,
  clearCart
} = require('../models/cart');
const { findMonetizationPlansByIds, findMonetizationPlanById } = require('../models/monetizationPlan');
const { findCourseById } = require('../models/courseModel');
const { findBundleById } = require('../models/bundle');
const { findCategoryById } = require('../models/category');
const { buildEligibilityContext, resolveAssetEligibility } = require('./buyEligibilityService');
const { serializePlan } = require('./catalogService');
const { isCommerceEnabled } = require('../utils/commerce');

const idStr = (value) => String(value && value._id ? value._id : value);

const resolveAssetName = async (lmsId, assetType, assetId) => {
  if (assetType === 'Platform') return 'Platform access';
  if (!assetId) return 'Unknown';
  try {
    if (assetType === 'Course') {
      const course = await findCourseById(lmsId, assetId);
      return course ? course.Title : 'Unknown course';
    }
    if (assetType === 'Bundle') {
      const bundle = await findBundleById(lmsId, assetId);
      return bundle ? bundle.Bundle_name : 'Unknown bundle';
    }
    if (assetType === 'Category') {
      const category = await findCategoryById(lmsId, assetId);
      return category ? category.Category_Name : 'Unknown category';
    }
  } catch {
    return 'Unknown';
  }
  return 'Unknown';
};

/**
 * Hydrate the cart: re-resolve plans, drop dead/archived/foreign rows, and attach
 * server price + asset name + eligibility.
 */
const getCart = async (lmsId, studentId) => {
  const cart = await findCartByStudent(lmsId, studentId);
  const rawItems = cart && cart.items ? cart.items : [];
  // Legacy carts may contain the same plan more than once because the previous
  // `$addToSet` compared the complete embedded object, including `addedAt`.
  // Deduplicate by the actual cart identity before hydrating/rendering.
  const uniqueRawItems = [];
  const seenPlanIds = new Set();
  for (const item of rawItems) {
    const planId = idStr(item.monetizationPlanId);
    if (!planId || seenPlanIds.has(planId)) continue;
    seenPlanIds.add(planId);
    uniqueRawItems.push(item);
  }
  const planIds = uniqueRawItems.map((i) => i.monetizationPlanId);

  const plans = planIds.length ? await findMonetizationPlansByIds(planIds) : [];
  const planMap = new Map(plans.map((p) => [idStr(p._id), p]));

  const context = await buildEligibilityContext(lmsId, studentId);

  const items = [];
  for (const raw of uniqueRawItems) {
    const plan = planMap.get(idStr(raw.monetizationPlanId));
    // Drop rows whose plan vanished, was archived, or belongs to another LMS.
    if (!plan || plan.archived || String(plan.LMS_ID) !== String(lmsId)) {
      continue;
    }
    const eligibility = await resolveAssetEligibility(lmsId, studentId, {
      assetType: plan.asset_type,
      assetId: plan.asset_id,
      plans: [plan],
      context
    });
    items.push({
      monetizationPlanId: idStr(plan._id),
      plan: serializePlan(plan),
      assetName: await resolveAssetName(lmsId, plan.asset_type, plan.asset_id),
      price: plan.price,
      eligibility
    });
  }

  const subtotal = Math.round(items.reduce((sum, i) => sum + (i.price || 0), 0) * 100) / 100;

  return {
    items,
    count: items.length,
    subtotal
  };
};

const addItem = async (lmsId, studentId, monetizationPlanId) => {
  if (!monetizationPlanId) {
    throw createError(400, 'monetizationPlanId is required');
  }

  const lms = await findLmsConfigurationById(lmsId);
  if (!lms) {
    throw createError(404, 'LMS not found');
  }
  if (!isCommerceEnabled(lms)) {
    throw createError(403, 'Commerce is disabled for this LMS');
  }

  const planDoc = await findMonetizationPlanById(monetizationPlanId);
  if (!planDoc || String(planDoc.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Monetization plan not found');
  }
  if (planDoc.archived) {
    throw createError(400, 'This plan is no longer available');
  }

  // Block adding content the student already has active access to (Decision 5).
  const eligibility = await resolveAssetEligibility(lmsId, studentId, {
    assetType: planDoc.asset_type,
    assetId: planDoc.asset_id,
    plans: [planDoc]
  });
  if (eligibility.state === 'active' || eligibility.state === 'covered') {
    throw createError(409, 'You already have access to this content');
  }

  await upsertCartItem(lmsId, studentId, monetizationPlanId);
  return getCart(lmsId, studentId);
};

const removeItem = async (lmsId, studentId, monetizationPlanId) => {
  await removeCartItem(lmsId, studentId, monetizationPlanId);
  return getCart(lmsId, studentId);
};

const clear = async (lmsId, studentId) => {
  await clearCart(lmsId, studentId);
  return getCart(lmsId, studentId);
};

/**
 * Pre-charge validation of the persisted cart (Decision 6). Delegates to the
 * checkout validator (lazy-required to avoid a require cycle).
 */
const validateCart = async (lmsId, studentId, domain, { couponName } = {}) => {
  const { validateCheckout } = require('./studentCommerceService');
  const cart = await getCart(lmsId, studentId);
  const items = cart.items.map((i) => ({ monetizationPlanId: i.monetizationPlanId, price: i.price }));
  return validateCheckout(studentId, lmsId, domain, { items, couponName });
};

module.exports = {
  getCart,
  addItem,
  removeItem,
  clear,
  validateCart
};
