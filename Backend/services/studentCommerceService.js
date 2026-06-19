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
const crypto = require('crypto');
const { resolveLmsByDomain } = require('./studentService');
const { validateAndCalculateDiscount } = require('./couponService');
const { findMonetizationPlansByIds, findMonetizationPlanById } = require('../models/monetizationPlan');
const { getAdapter, getAdapterForClientGateway } = require('./paymentGateways');
const {
  resolveActiveGateway,
  getActiveGatewaysForCheckout
} = require('./paymentGatewayService');
const {
  createStudentTransactions,
  findByGatewayTransactionId,
  findTransactionsByStudent
} = require('../models/studentTransaction');
const { findLmsConfigurationById } = require('../models/lmsConfiguration');
const { buildAndCreateEnrollment } = require('./enrollmentService');
const { clearCart, removeCartItem } = require('../models/cart');
const { listAccessibleCourses } = require('./courseAccessService');
const { findCourseById, findCoursesByLMS } = require('../models/courseModel');
const { findBundleById } = require('../models/bundle');
const { findCategoryById } = require('../models/category');
const { buildEligibilityContext, resolveAssetEligibility } = require('./buyEligibilityService');
const { isCommerceEnabled } = require('../utils/commerce');
const { notify, tryNotifyStudent } = require('./notificationService');
const { findAdminsByLms } = require('../models/admin');

const assetExists = async (lmsId, assetType, assetId) => {
  if (assetType === 'Platform') return true;
  if (!assetId) return false;
  try {
    if (assetType === 'Course') return Boolean(await findCourseById(lmsId, assetId));
    if (assetType === 'Bundle') return Boolean(await findBundleById(lmsId, assetId));
    if (assetType === 'Category') return Boolean(await findCategoryById(lmsId, assetId));
  } catch {
    return false;
  }
  return false;
};

const resolveAssetName = async (lmsId, assetType, assetId) => {
  if (assetType === 'Platform') return 'Platform access';
  if (!assetId) return 'Unknown';
  try {
    if (assetType === 'Course') {
      const c = await findCourseById(lmsId, assetId);
      return c ? c.Title : 'Unknown course';
    }
    if (assetType === 'Bundle') {
      const b = await findBundleById(lmsId, assetId);
      return b ? b.Bundle_name : 'Unknown bundle';
    }
    if (assetType === 'Category') {
      const cat = await findCategoryById(lmsId, assetId);
      return cat ? cat.Category_Name : 'Unknown category';
    }
  } catch {
    return 'Unknown';
  }
  return 'Unknown';
};

// Best-effort admin notification of a completed sale (Decision 10). Never throws —
// a notification failure must not roll back a completed purchase.
const notifyAdminsOfSale = async (lmsId, { gatewayTransactionId, total, currency, studentId, itemCount }) => {
  try {
    const admins = await findAdminsByLms(lmsId);
    await Promise.all(
      admins.map((admin) =>
        notify({
          recipientAdminId: admin._id,
          lmsId,
          type: 'sale',
          title: 'New sale',
          message: `A student purchased ${itemCount} item${itemCount === 1 ? '' : 's'} for ${currency} ${total}.`,
          data: { gatewayTransactionId, total, currency, studentId, itemCount }
        })
      )
    );
  } catch {
    // swallow — notifications are non-critical
  }
};

// Student purchase receipt (Decision 42 — "Purchase receipt / order placed → Student").
const notifyStudentReceipt = async (lmsId, studentId, { gatewayTransactionId, total, currency, itemCount }) => {
  await tryNotifyStudent({
    recipientStudentId: studentId,
    lmsId,
    type: 'receipt',
    title: 'Order confirmed',
    message: total > 0
      ? `Your order of ${itemCount} item${itemCount === 1 ? '' : 's'} for ${currency} ${total} is confirmed.`
      : `Your free enrollment is confirmed.`,
    data: { gatewayTransactionId, total, currency, itemCount, link: '/orders' }
  });
};

// Failed-payment notice (Decision 42). Deliberately omits gateway error detail.
const notifyPaymentFailed = async (lmsId, studentId, { total, currency }) => {
  await tryNotifyStudent({
    recipientStudentId: studentId,
    lmsId,
    type: 'payment_failed',
    title: 'Payment failed',
    message: `We couldn't process your payment of ${currency} ${total}. No charge was made — please try again.`,
    data: { total, currency, link: '/cart' }
  });
};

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

// ── Active gateways for the storefront checkout (Decision 1 respects commerce) ──

const listCheckoutGateways = async (domain) => {
  const lms = await resolveLmsByDomain(domain);
  if (!isCommerceEnabled(lms)) {
    return { commerceEnabled: false, gateways: [] };
  }
  // id + name + logo so the storefront can render a proper picker (Decision 38).
  const gateways = await getActiveGatewaysForCheckout(lms.LMS_ID);
  return {
    commerceEnabled: true,
    currency: lms.Currency || 'USD',
    gateways
  };
};

// ── Checkout re-validation / diff (Decision 6) ──

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Re-resolve every checkout item server-side WITHOUT charging, returning a
 * structured diff. Only a `clean` result should proceed to the gateway. Issues:
 *   deleted | unpublished | now_owned | price_changed | coupon_invalid |
 *   coupon_expired | minimum_not_met
 */
const validateCheckout = async (studentId, lmsId, domain, payload) => {
  const lms = await resolveLmsByDomain(domain);
  if (String(lms.LMS_ID) !== String(lmsId)) {
    throw createError(403, 'Token LMS does not match this domain');
  }

  const commerceEnabled = isCommerceEnabled(lms);
  const data = payload || {};
  const items = Array.isArray(data.items) ? data.items : [];
  const couponName = data.couponName || data.coupon_name || null;

  const planIds = items.map((i) => i.monetizationPlanId);
  const plans = planIds.length ? await findMonetizationPlansByIds(planIds) : [];
  const planMap = new Map(plans.map((p) => [String(p._id), p]));
  const context = await buildEligibilityContext(lmsId, studentId);

  const issues = [];
  const resultItems = [];
  const cleanCartItems = [];

  for (const item of items) {
    const id = String(item.monetizationPlanId);
    const plan = planMap.get(id);
    const itemIssues = [];
    let currentPrice = null;

    if (!plan || String(plan.LMS_ID) !== String(lmsId)) {
      itemIssues.push('deleted');
    } else if (plan.archived) {
      itemIssues.push('unpublished');
    } else {
      currentPrice = plan.price;
      if (typeof item.price === 'number' && round2(item.price) !== round2(plan.price)) {
        itemIssues.push('price_changed');
      }
      if (!(await assetExists(lmsId, plan.asset_type, plan.asset_id))) {
        itemIssues.push('unpublished');
      }
      const elig = await resolveAssetEligibility(lmsId, studentId, {
        assetType: plan.asset_type,
        assetId: plan.asset_id,
        plans: [plan],
        context
      });
      if (elig.state === 'active' || elig.state === 'covered') {
        itemIssues.push('now_owned');
      }
    }

    const ok = itemIssues.length === 0;
    if (ok) {
      cleanCartItems.push({ index: cleanCartItems.length, monetizationPlanId: id, price: plan.price, plan });
    }
    resultItems.push({
      monetizationPlanId: id,
      ok,
      issues: itemIssues,
      displayPrice: typeof item.price === 'number' ? item.price : null,
      currentPrice
    });
    issues.push(...itemIssues);
  }

  let coupon = { ok: true, issue: null, totalDiscount: 0, couponName: null };
  if (couponName) {
    if (cleanCartItems.length === 0) {
      coupon = { ok: false, issue: 'coupon_invalid', totalDiscount: 0, couponName };
      issues.push('coupon_invalid');
    } else {
      try {
        const discountResult = await validateAndCalculateDiscount(lmsId, couponName, cleanCartItems, { studentId });
        coupon = {
          ok: true,
          issue: null,
          totalDiscount: round2(discountResult.totalDiscount),
          couponName: discountResult.coupon.coupon_name
        };
      } catch (err) {
        // couponService tags errors with a `couponIssue` code (Decision 16).
        const msg = String(err.message || '').toLowerCase();
        const issue = err.couponIssue || (msg.includes('at least') ? 'minimum_not_met' : 'coupon_invalid');
        coupon = { ok: false, issue, totalDiscount: 0, couponName };
        issues.push(issue);
      }
    }
  }

  const subtotal = round2(cleanCartItems.reduce((s, i) => s + i.price, 0));
  const total = round2(Math.max(0, subtotal - coupon.totalDiscount));
  const clean = commerceEnabled && items.length > 0 && issues.length === 0;

  return {
    clean,
    commerceEnabled,
    currency: lms.Currency || 'USD',
    items: resultItems,
    coupon,
    subtotal,
    total,
    issues: [...new Set(issues)]
  };
};

// ── §8.10.2.2  POST /api/lms/:domain/checkout/initiate ──

/**
 * Initiate a checkout session. Creates a payment session via the gateway
 * adapter and returns the session info (redirect URL / session ID).
 *
 * A pre-charge re-validation (Decision 6) runs first; a cart that is not clean
 * is rejected with a 409 carrying the diff, and NOTHING is charged.
 */
const initiateCheckout = async (studentId, lmsId, domain, payload) => {
  const lms = await resolveLmsByDomain(domain);

  if (String(lms.LMS_ID) !== String(lmsId)) {
    throw createError(403, 'Token LMS does not match this domain');
  }

  if (!isCommerceEnabled(lms)) {
    throw createError(403, 'Commerce is disabled for this LMS');
  }

  const data = payload || {};
  const items = Array.isArray(data.items) ? data.items : [];
  const gatewayId = data.gatewayId;
  const gatewayType = data.gatewayType;
  const couponName = data.couponName || null;

  if (items.length === 0) {
    throw createError(400, 'Cart must contain at least one item');
  }

  if (!gatewayId && !gatewayType) {
    throw createError(400, 'A payment method is required');
  }

  // Re-validate the cart before charging. Reject a dirty cart with the diff.
  const diff = await validateCheckout(studentId, lmsId, domain, { items, couponName });
  if (!diff.clean) {
    const error = createError(409, 'Your cart changed — please review before paying');
    error.diff = diff;
    throw error;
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
    const discountResult = await validateAndCalculateDiscount(lmsId, couponName, cartItems, { studentId });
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

  // Resolve the active gateway by id (Decision 40), name as fallback.
  const selectedGateway = await resolveActiveGateway(lmsId, { gatewayId, gatewayType });
  const selectedGatewayType = selectedGateway.GatewayType;

  // Get adapter and create session (or charge in sandbox mode)
  const adapter = await getAdapterForClientGateway(selectedGateway);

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
    let chargeResult;
    try {
      chargeResult = await adapter.charge(totalCharge, currency, {
        studentId,
        lmsId,
        itemCount: cartItems.length
      });
    } catch (err) {
      // Payment failed (Decision 42). Notify the student WITHOUT leaking gateway
      // internals, then rethrow so the request still fails as before.
      await notifyPaymentFailed(lmsId, studentId, { total: round2(totalCharge), currency });
      throw err;
    }

    // For sandbox: immediately process enrollment
    const enrollmentResult = await grantEnrollments(
      lmsId, studentId, cartItems, finalAmounts, perItemDiscount,
      chargeResult.transactionId, selectedGatewayType, currency, couponId,
      selectedGateway.PaymentGateway_ID
    );

    // Cart is fully purchased — empty it (Decision 3 server-persisted cart).
    await clearCart(lmsId, studentId);

    await notifyAdminsOfSale(lmsId, {
      gatewayTransactionId: chargeResult.transactionId,
      total: round2(totalCharge),
      currency,
      studentId,
      itemCount: cartItems.length
    });
    await notifyStudentReceipt(lmsId, studentId, {
      gatewayTransactionId: chargeResult.transactionId,
      total: round2(totalCharge),
      currency,
      itemCount: cartItems.length
    });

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
    // Payment was not successful — notify the student (best-effort, no gateway
    // internals) but don't process the order (Decision 42).
    if (studentId) {
      const currency = (lms.Currency) || 'USD';
      await notifyPaymentFailed(lmsId, studentId, { total: data.amount || '', currency });
    }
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

  const orderTotal = round2(finalAmounts.reduce((s, a) => s + (a || 0), 0));
  await notifyAdminsOfSale(lmsId, {
    gatewayTransactionId, total: orderTotal, currency, studentId, itemCount: cartItems.length
  });
  await notifyStudentReceipt(lmsId, studentId, {
    gatewayTransactionId, total: orderTotal, currency, itemCount: cartItems.length
  });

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
  gatewayTransactionId, gatewayType, currency, couponId, paymentGatewayId = null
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
    PaymentGateway_ID: paymentGatewayId,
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

// ── Free enrollment (Decision 4) — price-0 plans skip cart + gateway ──

const enrollFree = async (studentId, lmsId, domain, payload) => {
  const lms = await resolveLmsByDomain(domain);
  if (String(lms.LMS_ID) !== String(lmsId)) {
    throw createError(403, 'Token LMS does not match this domain');
  }
  if (!isCommerceEnabled(lms)) {
    throw createError(403, 'Commerce is disabled for this LMS');
  }

  const monetizationPlanId = payload && payload.monetizationPlanId;
  if (!monetizationPlanId) {
    throw createError(400, 'monetizationPlanId is required');
  }

  const plan = await findMonetizationPlanById(monetizationPlanId);
  if (!plan || String(plan.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Monetization plan not found');
  }
  if (plan.archived) {
    throw createError(400, 'This plan is no longer available');
  }
  if (plan.price && plan.price > 0) {
    throw createError(400, 'This plan is not free — use checkout');
  }

  const elig = await resolveAssetEligibility(lmsId, studentId, {
    assetType: plan.asset_type,
    assetId: plan.asset_id,
    plans: [plan]
  });
  if (elig.state === 'active' || elig.state === 'covered') {
    throw createError(409, 'You already have access to this content');
  }

  const currency = lms.Currency || 'USD';
  const gatewayTransactionId = `free_${crypto.randomBytes(12).toString('hex')}`;

  const cartItems = [{ index: 0, monetizationPlanId: String(plan._id), price: 0, plan }];
  const result = await grantEnrollments(
    lmsId, studentId, cartItems, [0], [0], gatewayTransactionId, 'free', currency, null
  );

  // If it happened to be in the cart, drop it.
  await removeCartItem(lmsId, studentId, monetizationPlanId);

  await notifyAdminsOfSale(lmsId, {
    gatewayTransactionId, total: 0, currency, studentId, itemCount: 1
  });
  await notifyStudentReceipt(lmsId, studentId, {
    gatewayTransactionId, total: 0, currency, itemCount: 1
  });

  return {
    status: 'completed',
    gatewayTransactionId,
    totalCharge: 0,
    currency,
    ...result
  };
};

// ── Order history (Decision 10) — student-scoped receipts ──

const getOrderHistory = async (studentId, lmsId, domain) => {
  const lms = await resolveLmsByDomain(domain);
  if (String(lms.LMS_ID) !== String(lmsId)) {
    throw createError(403, 'Token LMS does not match this domain');
  }

  const txns = await findTransactionsByStudent(lmsId, studentId);
  const planIds = [...new Set(txns.map((t) => t.monetizationPlanID).filter(Boolean).map(String))];
  const plans = planIds.length ? await findMonetizationPlansByIds(planIds) : [];
  const planMap = new Map(plans.map((p) => [String(p._id), p]));

  const nameCache = new Map();
  const orders = new Map();

  for (const t of txns) {
    const key = t.GatewayTransactionID || String(t._id);
    if (!orders.has(key)) {
      orders.set(key, {
        gatewayTransactionId: key,
        date: t.DateandTime || t.createdAt,
        currency: t.Currency || lms.Currency || 'USD',
        gatewayType: t.GatewayType,
        items: [],
        total: 0,
        refunded: false
      });
    }
    const order = orders.get(key);

    // Reversal rows mark a refund but are not displayed as purchased items.
    if (t.status === 'reversal') {
      order.refunded = true;
      continue;
    }

    const plan = planMap.get(String(t.monetizationPlanID));
    const assetType = plan ? plan.asset_type : null;
    const assetId = plan ? plan.asset_id : null;
    const cacheKey = `${assetType}:${assetId}`;
    if (!nameCache.has(cacheKey)) {
      nameCache.set(cacheKey, await resolveAssetName(lmsId, assetType, assetId));
    }

    if (t.status === 'refunded') {
      order.refunded = true;
    }

    order.items.push({
      transactionId: String(t._id),
      assetType,
      assetId: assetId ? String(assetId) : null,
      assetName: nameCache.get(cacheKey),
      amount: t.amountSpent,
      status: t.status || 'completed'
    });
    order.total += t.amountSpent || 0;
  }

  // First still-accessible course → "Start learning" deep link.
  let startLearningCourseId = null;
  try {
    const accessible = await listAccessibleCourses(lmsId, studentId);
    if (accessible.length > 0) {
      startLearningCourseId = String(accessible[0]._id);
    }
  } catch {
    startLearningCourseId = null;
  }

  const orderList = [...orders.values()]
    .filter((o) => o.items.length > 0)
    .map((o) => ({ ...o, total: round2(o.total) }))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return { orders: orderList, startLearningCourseId };
};

// ── §8.10.2.4  POST /api/lms/:domain/enrollments/manual ──

// Already implemented in enrollmentService.js — the route for student-facing
// domain-scoped manual enrollment just calls the same service.

// ── §8.10.2.5  POST /api/lms/:domain/enrollments/:id/request-extension ──

// Already implemented in extensionRequestService.js — the route wires it up
// under the domain-scoped student-facing router.

module.exports = {
  applyCoupon,
  listCheckoutGateways,
  validateCheckout,
  initiateCheckout,
  enrollFree,
  getOrderHistory,
  processPaymentWebhook,
  grantEnrollments
};
