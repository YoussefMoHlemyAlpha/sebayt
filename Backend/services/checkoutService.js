const createError = require('http-errors');
const { findMonetizationPlansByIds, findMonetizationPlanById } = require('../models/monetizationPlan');
const { createStudentTransactions } = require('../models/studentTransaction');
const { createEnrollment } = require('../models/enrollment');
const { findLmsConfigurationById } = require('../models/lmsConfiguration');
const { findActiveGatewaysByLms } = require('../models/clientPaymentGateway');
const { getAdapter } = require('./paymentGateways');
const { validateAndCalculateDiscount } = require('./couponService');
const { resolveExpiresAt } = require('./commerceService');

/**
 * Idempotency cache (Constraint 5).
 * In-memory Map keyed by "LMS_ID:Student_ID:idempotencyKey".
 * TTL ~10 minutes. Entries are automatically cleaned up.
 *
 * For production at scale, replace this with Redis. The interface is the same:
 * get(key) → cached result or undefined, set(key, value, ttl).
 */
const idempotencyCache = new Map();
const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000; // 10 minutes

const setIdempotent = (key, value) => {
  idempotencyCache.set(key, value);
  setTimeout(() => idempotencyCache.delete(key), IDEMPOTENCY_TTL_MS);
};

/**
 * FR-18 — Cart & Checkout.
 *
 * Students add multiple diverse items to a cart and complete purchase in a
 * single transaction (single gateway charge).
 *
 * RESULT SHAPE: One studentTransaction document PER cart item, each with its
 * own monetizationPlanID and amountSpent. All docs from the same checkout share
 * the SAME GatewayTransactionID — this is the implicit order/cart grouping key.
 *
 * ACCESS CHECK CONTRACT (documented here for consumers):
 * A student currently has access to asset X if at least one Enrollment row
 * exists for LMS_ID + Student_ID + asset_type + asset_id where
 * Expires_At IS NULL OR Expires_At > now.
 *
 * OVERLAPPING PLANS: If a course belongs to a Category/Platform that also has
 * its own monetization plan, the most specific asset-level plan takes precedence
 * for CHECKOUT/PRICING purposes.
 *
 * ACCESS RESOLUTION GAP (TODO): Enrollment rows are created at the exact
 * asset_type/asset_id of the purchased plan — Bundle purchases do NOT explode
 * into per-course Enrollment rows. Whether a Bundle/Category/Platform-level
 * Enrollment grants access to an individual Course (via Bundle.Courses or
 * Course.Category_ID) is a SEPARATE access-resolution concern for the course
 * player. No hasAccess/canAccessCourse helper exists yet — this needs to be
 * implemented when the course player is built.
 *
 * @param {string} studentId - Student Mongo ID.
 * @param {string} lmsId - Tenant LMS ID.
 * @param {object} payload - { items: [{ monetizationPlanId }], couponName, gatewayType, idempotencyKey }
 */
const processCheckout = async (studentId, lmsId, payload) => {
  const { items, couponName, gatewayType, idempotencyKey } = payload || {};

  if (!Array.isArray(items) || items.length === 0) {
    throw createError(400, 'Cart must contain at least one item');
  }

  if (!gatewayType) {
    throw createError(400, 'gatewayType is required');
  }

  if (!idempotencyKey) {
    throw createError(400, 'idempotencyKey is required for checkout');
  }

  // 1. Idempotency check (Constraint 5).
  const cacheKey = `${lmsId}:${studentId}:${idempotencyKey}`;
  const cached = idempotencyCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  // 2. Resolve plans — verify all belong to this LMS.
  const planIds = items.map((i) => i.monetizationPlanId);
  const plans = await findMonetizationPlansByIds(planIds);

  if (plans.length !== planIds.length) {
    const foundIds = plans.map((p) => String(p._id));
    const missing = planIds.filter((id) => !foundIds.includes(String(id)));
    throw createError(404, `Monetization plan(s) not found: ${missing.join(', ')}`);
  }

  const foreignPlans = plans.filter((p) => String(p.LMS_ID) !== String(lmsId));
  if (foreignPlans.length > 0) {
    throw createError(403, 'All cart items must belong to your LMS');
  }

  // Build a map for quick lookup.
  const planMap = new Map(plans.map((p) => [String(p._id), p]));

  // 3. Calculate totals.
  const cartItems = items.map((item, index) => {
    const plan = planMap.get(String(item.monetizationPlanId));
    return {
      index,
      monetizationPlanId: String(plan._id),
      price: plan.price,
      plan
    };
  });

  const cartTotal = cartItems.reduce((sum, item) => sum + item.price, 0);

  // 4. Apply coupon (if provided).
  let couponId = null;
  const perItemDiscount = new Array(cartItems.length).fill(0);

  if (couponName) {
    const discountResult = await validateAndCalculateDiscount(lmsId, couponName, cartItems);
    couponId = discountResult.coupon._id;

    for (const { index, discount } of discountResult.itemDiscounts) {
      perItemDiscount[index] = discount;
    }
  }

  // Calculate per-item final amounts (round only here — never round intermediates).
  const finalAmounts = cartItems.map((item, index) => {
    const amount = Math.max(0, item.price - perItemDiscount[index]);
    // Round to 2 decimal places at the FINAL step only (Constraint 8).
    return Math.round(amount * 100) / 100;
  });

  const totalCharge = finalAmounts.reduce((sum, a) => sum + a, 0);

  // 5. Fetch tenant currency (Constraint 7).
  const lmsConfig = await findLmsConfigurationById(lmsId);
  const currency = (lmsConfig && lmsConfig.Currency) || 'USD';

  // 6. Verify the gateway is active for this tenant.
  const activeGateways = await findActiveGatewaysByLms(lmsId);
  const selectedGateway = activeGateways.find((g) => g.GatewayType === gatewayType);
  if (!selectedGateway) {
    throw createError(400, `Payment gateway "${gatewayType}" is not active for this LMS`);
  }

  // 7. Charge via the gateway factory (single charge for the entire cart).
  const adapter = await getAdapter(lmsId, gatewayType);
  const chargeResult = await adapter.charge(totalCharge, currency, {
    studentId,
    lmsId,
    itemCount: cartItems.length
  });

  const gatewayTransactionId = chargeResult.transactionId;
  const now = new Date();

  // 8. Create studentTransaction docs — one per cart item, all sharing same GatewayTransactionID.
  const transactionDocs = cartItems.map((item, index) => ({
    LMS_ID: lmsId,
    Student_ID: studentId,
    monetizationPlanID: item.plan._id,
    amountSpent: finalAmounts[index],
    Currency: currency,
    GatewayType: gatewayType,
    GatewayTransactionID: gatewayTransactionId,
    DateandTime: now,
    Coupon_ID: couponId, // null if no coupon applied
    DiscountApplied: Math.round(perItemDiscount[index] * 100) / 100 // 0 if no discount
  }));

  const transactions = await createStudentTransactions(transactionDocs);

  // 9. Create Enrollment docs — one per cart item.
  const enrollments = [];
  for (const item of cartItems) {
    const plan = item.plan;

    // SUBSCRIPTION plans: create enrollment with Expires_At = null.
    // TODO: Recurring renewal/billing-cycle logic is OUT OF SCOPE.
    let expiresAt;
    if (plan.monetization_type === 'SUBSCRIPTION') {
      expiresAt = null;
    } else {
      expiresAt = resolveExpiresAt(plan, now);
    }

    const enrollment = await createEnrollment({
      LMS_ID: lmsId,
      Student_ID: studentId,
      Date_Of_Enrollment: now,
      Monetization_Plan_ID: plan._id,
      asset_type: plan.asset_type,
      asset_id: plan.asset_id,
      Expires_At: expiresAt
    });

    enrollments.push(enrollment);
  }

  const result = {
    gatewayTransactionId,
    currency,
    totalCharge,
    items: cartItems.map((item, index) => ({
      monetizationPlanId: item.monetizationPlanId,
      price: item.price,
      discount: Math.round(perItemDiscount[index] * 100) / 100,
      amountSpent: finalAmounts[index],
      enrollmentId: enrollments[index] ? enrollments[index]._id : null,
      expiresAt: enrollments[index] ? enrollments[index].Expires_At : null
    })),
    couponId,
    createdAt: now
  };

  // 10. Cache for idempotency.
  setIdempotent(cacheKey, result);

  return result;
};

/**
 * List active payment gateways for student checkout UI.
 * Returns only Name + Logo — no credentials.
 */
const getCheckoutGateways = async (lmsId) => {
  const gateways = await findActiveGatewaysByLms(lmsId);
  return gateways.map((g) => ({
    gatewayType: g.GatewayType,
    // Logo is resolved from the seed PaymentGateway collection at the route level if needed.
  }));
};

module.exports = {
  processCheckout,
  getCheckoutGateways
};
