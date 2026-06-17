/**
 * Student-facing Commerce Service (§8.10.2).
 *
 * Handles coupon application, checkout initiation, webhook processing,
 * manual enrollment, and access extension requests.
 *
 * Reuses existing helpers: resolveExpiresAt (commerceService),
 * validateAndCalculateDiscount (couponService), getAdapter (paymentGateways).
 */

const createError = require('http-errors');
const { resolveLmsByDomain } = require('./studentService');
const { validateAndCalculateDiscount } = require('./couponService');
const { findMonetizationPlansByIds, findMonetizationPlanById } = require('../models/monetizationPlan');
const { findActiveGatewaysByLms } = require('../models/clientPaymentGateway');
const { getAdapter } = require('./paymentGateways');
const { createStudentTransactions, findByGatewayTransactionId } = require('../models/studentTransaction');
const { findEnrollmentById } = require('../models/enrollment');
const { findLmsConfigurationById } = require('../models/lmsConfiguration');
const { buildAndCreateEnrollment } = require('./enrollmentService');

// ── §8.10.2.1  POST /api/lms/:domain/cart/apply-coupon ──

/**
 * Validate a coupon against a cart and return the recalculated discount.
 * Does NOT mutate any server-side state.
 *
 * @param {string} domain - LMS domain (from :domain param).
 * @param {object} payload - { coupon_name, items: [{ monetizationPlanId, price? }] }
 */
const applyCoupon = async (domain, payload) => {
  const lms = await resolveLmsByDomain(domain);
  const lmsId = lms.LMS_ID;

  const data = payload || {};
  const couponName = String(data.coupon_name || '').trim();
  const items = Array.isArray(data.items) ? data.items : [];

  if (!couponName) {
    throw createError(400, 'coupon_name is required');
  }

  if (items.length === 0) {
    throw createError(400, 'Cart must contain at least one item');
  }

  // Resolve plan prices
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

  const planMap = new Map(plans.map((p) => [String(p._id), p]));

  const cartItems = items.map((item, index) => {
    const plan = planMap.get(String(item.monetizationPlanId));
    return {
      index,
      monetizationPlanId: String(plan._id),
      price: plan.price,
      plan
    };
  });

  // validateAndCalculateDiscount from couponService handles:
  //   - coupon not found (404)
  //   - not applicable to items (400)
  //   - cart total below minimum (400)
  const discountResult = await validateAndCalculateDiscount(lmsId, couponName, cartItems);

  const cartTotal = cartItems.reduce((sum, item) => sum + item.price, 0);
  const totalDiscount = Math.round(discountResult.totalDiscount * 100) / 100;
  const newTotal = Math.round((cartTotal - totalDiscount) * 100) / 100;

  return {
    couponName: discountResult.coupon.coupon_name,
    couponType: discountResult.coupon.coupon_type,
    discountValue: discountResult.coupon.discount_Value,
    cartTotal,
    totalDiscount,
    newTotal,
    items: cartItems.map((item, index) => ({
      monetizationPlanId: item.monetizationPlanId,
      price: item.price,
      discount: Math.round(discountResult.itemDiscounts[index].discount * 100) / 100,
      finalPrice: Math.round(Math.max(0, item.price - discountResult.itemDiscounts[index].discount) * 100) / 100
    }))
  };
};

// ── §8.10.2.2  POST /api/lms/:domain/checkout/initiate ──

/**
 * Initiate a checkout session. Creates a payment session via the gateway
 * adapter and returns the session info (redirect URL / session ID).
 */
const initiateCheckout = async (studentId, lmsId, domain, payload) => {
  const lms = await resolveLmsByDomain(domain);

  if (String(lms.LMS_ID) !== String(lmsId)) {
    throw createError(403, 'Token LMS does not match this domain');
  }

  const data = payload || {};
  const items = Array.isArray(data.items) ? data.items : [];
  const gatewayType = data.gatewayType;
  const couponName = data.couponName || null;

  if (items.length === 0) {
    throw createError(400, 'Cart must contain at least one item');
  }

  if (!gatewayType) {
    throw createError(400, 'gatewayType is required');
  }

  // Resolve plans
  const planIds = items.map((i) => i.monetizationPlanId);
  const plans = await findMonetizationPlansByIds(planIds);

  if (plans.length !== planIds.length) {
    throw createError(404, 'One or more monetization plans not found');
  }

  const foreignPlans = plans.filter((p) => String(p.LMS_ID) !== String(lmsId));
  if (foreignPlans.length > 0) {
    throw createError(403, 'All cart items must belong to your LMS');
  }

  const planMap = new Map(plans.map((p) => [String(p._id), p]));

  const cartItems = items.map((item, index) => {
    const plan = planMap.get(String(item.monetizationPlanId));
    return { index, monetizationPlanId: String(plan._id), price: plan.price, plan };
  });

  const cartTotal = cartItems.reduce((sum, item) => sum + item.price, 0);

  // Apply coupon if provided
  let couponId = null;
  let totalDiscount = 0;
  const perItemDiscount = new Array(cartItems.length).fill(0);

  if (couponName) {
    const discountResult = await validateAndCalculateDiscount(lmsId, couponName, cartItems);
    couponId = discountResult.coupon._id;
    totalDiscount = discountResult.totalDiscount;
    for (const { index, discount } of discountResult.itemDiscounts) {
      perItemDiscount[index] = discount;
    }
  }

  const finalAmounts = cartItems.map((item, index) => {
    const amount = Math.max(0, item.price - perItemDiscount[index]);
    return Math.round(amount * 100) / 100;
  });

  const totalCharge = finalAmounts.reduce((sum, a) => sum + a, 0);

  // Fetch currency
  const currency = (lms.Currency) || 'USD';

  // Verify gateway is active
  const activeGateways = await findActiveGatewaysByLms(lmsId);
  const selectedGateway = activeGateways.find((g) => g.GatewayType === gatewayType);
  if (!selectedGateway) {
    throw createError(400, `Payment gateway "${gatewayType}" is not active for this LMS`);
  }

  // Get adapter and create session (or charge in sandbox mode)
  const adapter = await getAdapter(lmsId, gatewayType);

  // If adapter supports createSession, use it; otherwise fall back to charge
  let sessionResult;
  if (typeof adapter.createSession === 'function') {
    sessionResult = await adapter.createSession(totalCharge, currency, {
      studentId,
      lmsId,
      items: cartItems.map((i) => ({
        monetizationPlanId: i.monetizationPlanId,
        amount: finalAmounts[i.index]
      })),
      couponId,
      couponName
    });
  } else {
    // MockAdapter / sandbox: process synchronously (like existing checkout)
    const chargeResult = await adapter.charge(totalCharge, currency, {
      studentId,
      lmsId,
      itemCount: cartItems.length
    });

    // For sandbox: immediately process enrollment
    const enrollmentResult = await grantEnrollments(
      lmsId, studentId, cartItems, finalAmounts, perItemDiscount,
      chargeResult.transactionId, gatewayType, currency, couponId
    );

    return {
      status: 'completed',
      gatewayTransactionId: chargeResult.transactionId,
      totalCharge,
      currency,
      ...enrollmentResult
    };
  }

  return {
    status: 'pending',
    sessionId: sessionResult.sessionId,
    redirectUrl: sessionResult.redirectUrl || null,
    totalCharge,
    currency
  };
};

// ── §8.10.2.3  POST /api/lms/:domain/webhooks/payment/:gatewayType ──

/**
 * Process a payment webhook callback.
 *
 * IDEMPOTENCY: If GatewayTransactionID already has StudentTransaction docs,
 * the webhook is a retry — return the existing result without double-processing.
 */
const processPaymentWebhook = async (domain, gatewayType, webhookPayload, rawBody, signature) => {
  const lms = await resolveLmsByDomain(domain);
  const lmsId = lms.LMS_ID;

  // Get adapter for webhook verification
  const adapter = await getAdapter(lmsId, gatewayType);

  // Verify webhook signature if adapter supports it
  if (typeof adapter.verifyWebhook === 'function') {
    const isValid = await adapter.verifyWebhook(rawBody, signature);
    if (!isValid) {
      throw createError(400, 'Invalid webhook signature');
    }
  }

  const data = webhookPayload || {};
  const gatewayTransactionId = data.gatewayTransactionId || data.transactionId || data.id;
  const studentId = data.studentId || (data.metadata && data.metadata.studentId);
  const status = data.status || 'success';

  if (!gatewayTransactionId) {
    throw createError(400, 'Missing gatewayTransactionId in webhook payload');
  }

  if (status !== 'success' && status !== 'completed' && status !== 'paid') {
    // Payment was not successful — log but don't process
    return { status: 'ignored', reason: `Payment status: ${status}` };
  }

  // IDEMPOTENCY CHECK: If transactions exist for this gatewayTransactionId, return them
  const existingTxns = await findByGatewayTransactionId(gatewayTransactionId);
  if (existingTxns.length > 0) {
    return {
      status: 'already_processed',
      gatewayTransactionId,
      transactionCount: existingTxns.length
    };
  }

  // Process the payment
  const items = data.items || [];
  const couponId = data.couponId || null;

  if (!studentId || items.length === 0) {
    throw createError(400, 'Invalid webhook payload: studentId and items are required');
  }

  const planIds = items.map((i) => i.monetizationPlanId);
  const plans = await findMonetizationPlansByIds(planIds);
  const planMap = new Map(plans.map((p) => [String(p._id), p]));

  const cartItems = items.map((item, index) => ({
    index,
    monetizationPlanId: String(item.monetizationPlanId),
    price: item.amount || item.price,
    plan: planMap.get(String(item.monetizationPlanId))
  }));

  const finalAmounts = cartItems.map((item) => item.price);
  const perItemDiscount = cartItems.map(() => 0);
  const currency = (lms.Currency) || 'USD';

  const result = await grantEnrollments(
    lmsId, studentId, cartItems, finalAmounts, perItemDiscount,
    gatewayTransactionId, gatewayType, currency, couponId
  );

  return {
    status: 'processed',
    gatewayTransactionId,
    ...result
  };
};

// ── Shared Enrollment Grant function ──

/**
 * Create StudentTransaction docs + Enrollment docs for completed payment.
 * Called by both checkout (sandbox) and webhook handler.
 *
 * @returns {{ transactions, enrollments }}
 */
const grantEnrollments = async (
  lmsId, studentId, cartItems, finalAmounts, perItemDiscount,
  gatewayTransactionId, gatewayType, currency, couponId
) => {
  const now = new Date();

  // Create transaction docs
  const transactionDocs = cartItems.map((item, index) => ({
    LMS_ID: lmsId,
    Student_ID: studentId,
    monetizationPlanID: item.plan._id,
    amountSpent: finalAmounts[index],
    Currency: currency,
    GatewayType: gatewayType,
    GatewayTransactionID: gatewayTransactionId,
    DateandTime: now,
    Coupon_ID: couponId,
    DiscountApplied: Math.round(perItemDiscount[index] * 100) / 100
  }));

  const transactions = await createStudentTransactions(transactionDocs);

  // Create enrollment docs
  const enrollments = [];
  for (const item of cartItems) {
    const plan = item.plan;
    if (!plan) continue;

    const enrollment = await buildAndCreateEnrollment(
      studentId,
      lmsId,
      plan.asset_type,
      plan.asset_id,
      plan,
      null,
      'webhook_or_checkout'
    );

    enrollments.push({
      id: enrollment._id,
      assetType: enrollment.asset_type,
      assetId: enrollment.asset_id,
      expiresAt: enrollment.Expires_At
    });
  }

  return { transactions: transactions.length, enrollments };
};

// ── §8.10.2.4  POST /api/lms/:domain/enrollments/manual ──

// Already implemented in enrollmentService.js — the route for student-facing
// domain-scoped manual enrollment just calls the same service.

// ── §8.10.2.5  POST /api/lms/:domain/enrollments/:id/request-extension ──

// Already implemented in extensionRequestService.js — the route wires it up
// under the domain-scoped student-facing router.

module.exports = {
  applyCoupon,
  initiateCheckout,
  processPaymentWebhook,
  grantEnrollments
};
