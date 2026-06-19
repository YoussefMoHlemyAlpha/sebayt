const createError = require('http-errors');
const { requirePermission } = require('./accessService');
const {
  createCoupon: createCouponDoc,
  findCouponsByLms,
  findCouponByName,
  findCouponById,
  updateCoupon: updateCouponDoc,
  deleteCoupon: deleteCouponDoc
} = require('../models/coupon');
const { findMonetizationPlansByIds } = require('../models/monetizationPlan');
const {
  countCouponRedemptions,
  countStudentCouponRedemptions
} = require('../models/studentTransaction');

// Parse + validate the optional redemption-control fields (Decision 16).
// Returns only the keys present in the payload so updates stay partial.
const parseRedemptionFields = (payload, { partial = false } = {}) => {
  const out = {};
  const num = (v, label) => {
    if (v === undefined || v === null || v === '') return undefined;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) {
      throw createError(400, `${label} must be a non-negative number`);
    }
    return n;
  };

  const usageLimit = num(payload.usageLimit, 'usageLimit');
  if (usageLimit !== undefined || (!partial && payload.usageLimit === null)) out.usageLimit = usageLimit ?? null;
  const perStudentLimit = num(payload.perStudentLimit, 'perStudentLimit');
  if (perStudentLimit !== undefined || (!partial && payload.perStudentLimit === null)) out.perStudentLimit = perStudentLimit ?? null;

  const parseDate = (v, label) => {
    if (v === undefined || v === null || v === '') return undefined;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) {
      throw createError(400, `${label} is not a valid date`);
    }
    return d;
  };
  const validFrom = parseDate(payload.validFrom, 'validFrom');
  const validUntil = parseDate(payload.validUntil, 'validUntil');
  if (validFrom !== undefined || (!partial && payload.validFrom === null)) out.validFrom = validFrom ?? null;
  if (validUntil !== undefined || (!partial && payload.validUntil === null)) out.validUntil = validUntil ?? null;

  if (validFrom && validUntil && validUntil < validFrom) {
    throw createError(400, 'validUntil must be on or after validFrom');
  }

  return out;
};

/**
 * Op 8.9.5.2 — Create a coupon.
 */
const createCoupon = async (adminId, lmsId, data) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_payments');

  const payload = data || {};
  const couponName = String(payload.coupon_name || '').trim();
  const couponType = payload.coupon_type;
  const discountValue = payload.discount_Value;
  const minimumActivation = payload.Minimum_Activation || 0;
  const planIds = Array.isArray(payload.Monetization_plans_IDs) ? payload.Monetization_plans_IDs : [];

  // Validate coupon_name: no spaces allowed.
  if (!couponName) {
    throw createError(400, 'coupon_name is required');
  }
  if (/\s/.test(couponName)) {
    throw createError(400, 'coupon_name must not contain spaces');
  }

  // Check uniqueness within LMS.
  const existing = await findCouponByName(lmsId, couponName);
  if (existing) {
    throw createError(409, 'A coupon with this name already exists in this LMS');
  }

  // Validate coupon_type.
  if (!['percentage', 'fixed'].includes(couponType)) {
    throw createError(400, 'coupon_type must be "percentage" or "fixed"');
  }

  // Validate discount_Value.
  if (typeof discountValue !== 'number' || discountValue <= 0) {
    throw createError(400, 'discount_Value must be a positive number');
  }
  if (couponType === 'percentage' && discountValue > 100) {
    throw createError(400, 'Percentage discount cannot exceed 100');
  }

  // Validate that all referenced plans belong to this LMS.
  if (planIds.length > 0) {
    const plans = await findMonetizationPlansByIds(planIds);
    const foundIds = plans.map((p) => String(p._id));
    const missingIds = planIds.filter((id) => !foundIds.includes(String(id)));
    if (missingIds.length > 0) {
      throw createError(400, `Monetization plan(s) not found: ${missingIds.join(', ')}`);
    }
    const foreignPlans = plans.filter((p) => String(p.LMS_ID) !== String(lmsId));
    if (foreignPlans.length > 0) {
      throw createError(403, 'All referenced monetization plans must belong to this LMS');
    }
  }

  const coupon = await createCouponDoc({
    LMS_ID: lmsId,
    coupon_name: couponName,
    coupon_type: couponType,
    discount_Value: discountValue,
    Monetization_plans_IDs: planIds,
    Minimum_Activation: minimumActivation,
    ...parseRedemptionFields(payload, { partial: false })
  });

  return serializeCoupon(coupon);
};

/**
 * List all coupons for an LMS.
 */
const listCoupons = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_payments');

  const coupons = await findCouponsByLms(lmsId);
  return coupons.map(serializeCoupon);
};

/**
 * Update a coupon. coupon_name uniqueness is re-checked when renamed.
 */
const updateCoupon = async (adminId, lmsId, couponId, data) => {
  if (!lmsId || !couponId) {
    throw createError(400, 'lmsId and couponId are required');
  }

  await requirePermission(adminId, lmsId, 'manage_payments');

  const coupon = await findCouponById(couponId);
  if (!coupon || String(coupon.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Coupon not found');
  }

  const payload = data || {};
  const update = {};

  if (payload.coupon_name !== undefined) {
    const couponName = String(payload.coupon_name || '').trim();
    if (!couponName) {
      throw createError(400, 'coupon_name is required');
    }
    if (/\s/.test(couponName)) {
      throw createError(400, 'coupon_name must not contain spaces');
    }
    const existing = await findCouponByName(lmsId, couponName);
    if (existing && String(existing._id) !== String(couponId)) {
      throw createError(409, 'A coupon with this name already exists in this LMS');
    }
    update.coupon_name = couponName;
  }

  if (payload.coupon_type !== undefined) {
    if (!['percentage', 'fixed'].includes(payload.coupon_type)) {
      throw createError(400, 'coupon_type must be "percentage" or "fixed"');
    }
    update.coupon_type = payload.coupon_type;
  }

  if (payload.discount_Value !== undefined) {
    if (typeof payload.discount_Value !== 'number' || payload.discount_Value <= 0) {
      throw createError(400, 'discount_Value must be a positive number');
    }
    const type = update.coupon_type || coupon.coupon_type;
    if (type === 'percentage' && payload.discount_Value > 100) {
      throw createError(400, 'Percentage discount cannot exceed 100');
    }
    update.discount_Value = payload.discount_Value;
  }

  if (payload.Minimum_Activation !== undefined) {
    update.Minimum_Activation = payload.Minimum_Activation || 0;
  }

  if (payload.Monetization_plans_IDs !== undefined) {
    const planIds = Array.isArray(payload.Monetization_plans_IDs) ? payload.Monetization_plans_IDs : [];
    if (planIds.length > 0) {
      const plans = await findMonetizationPlansByIds(planIds);
      const foundIds = plans.map((p) => String(p._id));
      const missingIds = planIds.filter((id) => !foundIds.includes(String(id)));
      if (missingIds.length > 0) {
        throw createError(400, `Monetization plan(s) not found: ${missingIds.join(', ')}`);
      }
      const foreignPlans = plans.filter((p) => String(p.LMS_ID) !== String(lmsId));
      if (foreignPlans.length > 0) {
        throw createError(403, 'All referenced monetization plans must belong to this LMS');
      }
    }
    update.Monetization_plans_IDs = planIds;
  }

  Object.assign(update, parseRedemptionFields(payload, { partial: true }));

  const updated = await updateCouponDoc(lmsId, couponId, update);
  return serializeCoupon(updated);
};

/**
 * Delete a coupon (coupons carry no enrollment history, so hard delete is safe).
 */
const deleteCoupon = async (adminId, lmsId, couponId) => {
  if (!lmsId || !couponId) {
    throw createError(400, 'lmsId and couponId are required');
  }

  await requirePermission(adminId, lmsId, 'manage_payments');

  const deleted = await deleteCouponDoc(lmsId, couponId);
  if (!deleted) {
    throw createError(404, 'Coupon not found');
  }

  return { id: couponId, deleted: true };
};

/**
 * FR-17 — Validate and calculate discount for a coupon applied to a cart.
 *
 * MULTI-ITEM DISCOUNT SPLITTING:
 * - percentage: apply discount_Value% independently to each eligible item's price.
 * - fixed: distribute discount_Value proportionally across eligible items based on
 *   each item's share of the eligible items' combined subtotal. The per-item
 *   DiscountApplied values sum to discount_Value, capped at the eligible subtotal.
 *
 * Minimum_Activation is a CART-TOTAL FLOOR — the coupon is only valid if the sum
 * of ALL cart items' prices (before discount) >= Minimum_Activation. This is
 * cart-level, not per-item.
 *
 * @param {string} lmsId - Tenant LMS ID.
 * @param {string} couponName - The coupon code.
 * @param {Array<{ monetizationPlanId: string, price: number }>} cartItems - Cart items with plan IDs and prices.
 * @param {{ studentId?: string }} [opts] - when studentId is present, enforce
 *   the per-student redemption cap (Decision 16).
 * @returns {{ coupon, itemDiscounts: Array<{ index, discount }>, totalDiscount }}
 *
 * Errors thrown carry a `couponIssue` code so callers can map them into the
 * checkout diff: coupon_invalid | coupon_expired | coupon_limit_reached |
 * coupon_already_used | minimum_not_met.
 */
const fail = (status, message, couponIssue) => {
  const err = createError(status, message);
  err.couponIssue = couponIssue;
  return err;
};

const validateAndCalculateDiscount = async (lmsId, couponName, cartItems, opts = {}) => {
  const coupon = await findCouponByName(lmsId, couponName);

  if (!coupon) {
    throw fail(404, 'Coupon not found', 'coupon_invalid');
  }

  // Validity window (Decision 16).
  const now = Date.now();
  if (coupon.validFrom && new Date(coupon.validFrom).getTime() > now) {
    throw fail(400, 'This coupon is not active yet', 'coupon_expired');
  }
  if (coupon.validUntil && new Date(coupon.validUntil).getTime() < now) {
    throw fail(400, 'This coupon has expired', 'coupon_expired');
  }

  // Redemption caps (Decision 16) — derived from completed transactions.
  if (coupon.usageLimit && coupon.usageLimit > 0) {
    const total = await countCouponRedemptions(lmsId, coupon._id);
    if (total >= coupon.usageLimit) {
      throw fail(400, 'This coupon has reached its redemption limit', 'coupon_limit_reached');
    }
  }
  if (opts.studentId && coupon.perStudentLimit && coupon.perStudentLimit > 0) {
    const used = await countStudentCouponRedemptions(lmsId, opts.studentId, coupon._id);
    if (used >= coupon.perStudentLimit) {
      throw fail(400, 'You have already used this coupon', 'coupon_already_used');
    }
  }

  // Cart-total floor check (Minimum_Activation).
  const cartTotal = cartItems.reduce((sum, item) => sum + item.price, 0);
  if (coupon.Minimum_Activation && cartTotal < coupon.Minimum_Activation) {
    throw fail(400, `Cart total must be at least ${coupon.Minimum_Activation} to use this coupon`, 'minimum_not_met');
  }

  // Determine which cart items are eligible (their plan ID is in Monetization_plans_IDs).
  const couponPlanIds = (coupon.Monetization_plans_IDs || []).map((id) => String(id));
  const itemDiscounts = cartItems.map((item, index) => {
    const eligible = couponPlanIds.length === 0 || couponPlanIds.includes(String(item.monetizationPlanId));
    return { index, eligible, price: item.price, discount: 0 };
  });

  const eligibleItems = itemDiscounts.filter((i) => i.eligible);

  if (eligibleItems.length === 0) {
    throw createError(400, 'This coupon does not apply to any items in your cart');
  }

  const eligibleSubtotal = eligibleItems.reduce((sum, i) => sum + i.price, 0);

  if (coupon.coupon_type === 'percentage') {
    // Percentage: apply discount_Value% independently to each eligible item.
    for (const item of eligibleItems) {
      item.discount = item.price * (coupon.discount_Value / 100);
    }
  } else {
    // Fixed: distribute discount_Value proportionally across eligible items.
    // Capped at the eligible subtotal (can't discount more than the total).
    const effectiveDiscount = Math.min(coupon.discount_Value, eligibleSubtotal);

    for (const item of eligibleItems) {
      if (eligibleSubtotal > 0) {
        item.discount = (item.price / eligibleSubtotal) * effectiveDiscount;
      }
    }
  }

  // Write per-item discounts back (do NOT round intermediate values).
  const totalDiscount = itemDiscounts.reduce((sum, i) => sum + i.discount, 0);

  return {
    coupon,
    itemDiscounts: itemDiscounts.map(({ index, discount }) => ({ index, discount })),
    totalDiscount
  };
};

const serializeCoupon = (coupon) => ({
  id: coupon._id,
  lmsId: coupon.LMS_ID,
  couponName: coupon.coupon_name,
  couponType: coupon.coupon_type,
  discountValue: coupon.discount_Value,
  monetizationPlanIds: coupon.Monetization_plans_IDs || [],
  minimumActivation: coupon.Minimum_Activation,
  usageLimit: coupon.usageLimit ?? null,
  perStudentLimit: coupon.perStudentLimit ?? null,
  validFrom: coupon.validFrom || null,
  validUntil: coupon.validUntil || null,
  createdAt: coupon.createdAt,
  updatedAt: coupon.updatedAt
});

module.exports = {
  createCoupon,
  listCoupons,
  updateCoupon,
  deleteCoupon,
  validateAndCalculateDiscount,
  serializeCoupon
};
