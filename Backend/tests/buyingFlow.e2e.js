/**
 * End-to-end verification for Feature 1 — Student Storefront Buying Flow.
 *
 * Drives the real services against MongoDB on an isolated, throwaway tenant
 * (cleaned up at the end). Run with:
 *   PAYMENT_SANDBOX_MODE=true node tests/buyingFlow.e2e.js
 *
 * Covers: catalog + eligibility, server cart, coupon, clean checkout (enrollment
 * + transaction + admin sale notification), free enrol, refund (revoke + reversal),
 * checkout diff on a now-owned item, and the commerce-disabled guard.
 */

process.env.PAYMENT_SANDBOX_MODE = process.env.PAYMENT_SANDBOX_MODE || 'true';

const assert = require('assert');
const mongoose = require('mongoose');

const run = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sebayt';
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });

  const { LmsConfiguration } = require('../models/lmsConfiguration');
  const { Course } = require('../models/courseModel');
  const { MonetizationPlan } = require('../models/monetizationPlan');
  const { Admin } = require('../models/admin');
  const { Student } = require('../models/student');
  const { Coupon } = require('../models/coupon');
  const { ClientPaymentGateway } = require('../models/clientPaymentGateway');
  const { Notification } = require('../models/notification');
  const { Enrollment } = require('../models/enrollment');
  const { StudentTransaction } = require('../models/studentTransaction');
  const { Cart } = require('../models/cart');

  const domain = `e2e-buy-${Date.now()}`;
  const created = { lms: null, course: null, paidPlan: null, freePlan: null, admin: null, student: null, coupon: null, gateway: null };

  const cleanup = async () => {
    const lmsId = created.lms && created.lms.LMS_ID;
    if (lmsId) {
      await Promise.all([
        Course.deleteMany({ LMS_ID: lmsId }),
        MonetizationPlan.deleteMany({ LMS_ID: lmsId }),
        Coupon.deleteMany({ LMS_ID: lmsId }),
        ClientPaymentGateway.deleteMany({ LMS_ID: lmsId }),
        Notification.deleteMany({ LMS_ID: lmsId }),
        Enrollment.deleteMany({ LMS_ID: lmsId }),
        StudentTransaction.deleteMany({ LMS_ID: lmsId }),
        Cart.deleteMany({ LMS_ID: lmsId }),
        Student.deleteMany({ LMS_ID: lmsId })
      ]);
      await LmsConfiguration.deleteOne({ LMS_ID: lmsId });
    }
    if (created.admin) await Admin.deleteOne({ _id: created.admin._id });
  };

  try {
    // ── Seed an isolated tenant ──
    const lmsId = new mongoose.Types.ObjectId();
    created.lms = await LmsConfiguration.create({
      _id: lmsId,
      LMS_ID: lmsId,
      LMS_Domain: domain,
      LMS_Name: 'E2E Academy',
      Currency: 'USD',
      Meta_Data: { commerce: { enabled: true } }
    });

    created.admin = await Admin.create({
      Name: 'E2E Owner',
      Email: `e2e-owner-${Date.now()}@example.com`,
      Password: 'x',
      Membership: [{ LMS_ID: lmsId, Account_type: 'owner' }]
    });

    created.student = await Student.create({
      LMS_ID: lmsId,
      name: 'E2E Student',
      email: `e2e-stu-${Date.now()}@example.com`,
      password: 'x',
      status: 'active'
    });
    const studentId = String(created.student._id);

    created.course = await Course.create({
      LMS_ID: lmsId,
      Title: 'E2E Course',
      Description: 'For testing',
      Sections: [{ Section_Title: 'Intro', Section_Type: 'Content' }]
    });

    created.paidPlan = await MonetizationPlan.create({
      LMS_ID: lmsId,
      asset_type: 'Course',
      asset_id: created.course._id,
      monetization_type: 'ONE_TIME',
      price: 100,
      name: 'Lifetime',
      default_policy: { type: 'LIFETIME' }
    });

    created.freePlan = await MonetizationPlan.create({
      LMS_ID: lmsId,
      asset_type: 'Course',
      asset_id: created.course._id,
      monetization_type: 'ONE_TIME',
      price: 0,
      name: 'Free',
      default_policy: { type: 'LIFETIME' }
    });

    created.coupon = await Coupon.create({
      LMS_ID: lmsId,
      coupon_name: 'SAVE10',
      coupon_type: 'percentage',
      discount_Value: 10,
      Monetization_plans_IDs: [],
      Minimum_Activation: 0
    });

    created.gateway = await ClientPaymentGateway.create({
      LMS_ID: lmsId,
      GatewayType: 'MockAdapter',
      Name: 'MockAdapter',
      isActive: true,
      credentials: { iv: 'x', authTag: 'x', data: 'x' }
    });

    const catalogService = require('../services/catalogService');
    const cartService = require('../services/cartService');
    const commerce = require('../services/studentCommerceService');
    const refundService = require('../services/refundService');
    const { canAccessCourse } = require('../services/courseAccessService');

    const paidPlanId = String(created.paidPlan._id);
    const freePlanId = String(created.freePlan._id);
    const courseId = String(created.course._id);

    // 1. Catalog detail shows plans + eligibility 'none' for the logged-in student.
    let detail = await catalogService.getCourseDetail(domain, courseId, studentId, lmsId);
    assert.ok(detail.commerceEnabled, 'commerce enabled');
    assert.strictEqual(detail.plans.length, 2, 'two plans surfaced');
    assert.strictEqual(detail.eligibility.state, 'none', 'no access yet');
    console.log('  ✓ 1. catalog detail + eligibility=none');

    // 2. Add paid plan to cart.
    let cart = await cartService.addItem(lmsId, studentId, paidPlanId);
    assert.strictEqual(cart.count, 1, 'one item in cart');
    assert.strictEqual(cart.items[0].price, 100, 'server-resolved price');
    console.log('  ✓ 2. add to cart');

    // 3. Eligibility now reflects in_cart.
    detail = await catalogService.getCourseDetail(domain, courseId, studentId, lmsId);
    assert.strictEqual(detail.eligibility.state, 'in_cart', 'item in cart');
    console.log('  ✓ 3. eligibility=in_cart');

    // 4. validateCheckout is clean with a valid coupon.
    let diff = await commerce.validateCheckout(studentId, lmsId, domain, {
      items: [{ monetizationPlanId: paidPlanId, price: 100 }],
      couponName: 'SAVE10'
    });
    assert.ok(diff.clean, 'cart is clean');
    assert.strictEqual(diff.coupon.totalDiscount, 10, '10% of 100 = 10');
    assert.strictEqual(diff.total, 90, 'total after discount');
    console.log('  ✓ 4. validateCheckout clean + coupon');

    // 5. Checkout charges and grants access + writes transaction + clears cart + notifies admin.
    const result = await commerce.initiateCheckout(studentId, lmsId, domain, {
      items: [{ monetizationPlanId: paidPlanId }],
      gatewayType: 'MockAdapter',
      couponName: 'SAVE10'
    });
    assert.strictEqual(result.status, 'completed', 'checkout completed');
    const access = await canAccessCourse(lmsId, studentId, courseId);
    assert.ok(access.allowed, 'student now has access');
    const txns = await StudentTransaction.find({ LMS_ID: lmsId, Student_ID: studentId });
    assert.strictEqual(txns.length, 1, 'one transaction');
    assert.strictEqual(txns[0].amountSpent, 90, 'charged discounted amount');
    const emptied = await cartService.getCart(lmsId, studentId);
    assert.strictEqual(emptied.count, 0, 'cart cleared after purchase');
    const saleNotes = await Notification.find({ LMS_ID: lmsId, type: 'sale' });
    assert.ok(saleNotes.length >= 1, 'admin sale notification raised');
    console.log('  ✓ 5. checkout: access + transaction + cart cleared + admin notified');

    // 6. Now-owned: eligibility=active, and a re-checkout is rejected with a diff.
    detail = await catalogService.getCourseDetail(domain, courseId, studentId, lmsId);
    assert.strictEqual(detail.eligibility.state, 'active', 'now active');
    let rejected = false;
    try {
      await commerce.initiateCheckout(studentId, lmsId, domain, {
        items: [{ monetizationPlanId: paidPlanId }],
        gatewayType: 'MockAdapter'
      });
    } catch (err) {
      rejected = true;
      assert.ok(err.diff, 'error carries diff');
      assert.ok(err.diff.issues.includes('now_owned'), 'diff flags now_owned');
    }
    assert.ok(rejected, 're-buying owned content is rejected');
    console.log('  ✓ 6. owned → active + checkout diff blocks double-pay');

    // 7. Order history reflects the purchase.
    const history = await commerce.getOrderHistory(studentId, lmsId, domain);
    assert.strictEqual(history.orders.length, 1, 'one order');
    assert.strictEqual(history.orders[0].items[0].assetName, 'E2E Course', 'asset name resolved');
    console.log('  ✓ 7. order history');

    // 8. Refund revokes access, writes a reversal, flips the original to refunded.
    const refund = await refundService.refundTransaction(String(created.admin._id), String(lmsId), String(txns[0]._id), { reason: 'test' });
    assert.strictEqual(refund.revokedEnrollments, 1, 'one enrollment revoked');
    const afterRefund = await canAccessCourse(lmsId, studentId, courseId);
    assert.ok(!afterRefund.allowed, 'access revoked after refund');
    const reversal = await StudentTransaction.findOne({ LMS_ID: lmsId, status: 'reversal' });
    assert.ok(reversal && reversal.amountSpent === -90, 'reversal row written');
    const original = await StudentTransaction.findById(txns[0]._id);
    assert.strictEqual(original.status, 'refunded', 'original marked refunded');
    console.log('  ✓ 8. refund: revoke + reversal + status');

    // 9. Free enrol grants access with a $0 transaction, no gateway.
    const freeStudent = await Student.create({ LMS_ID: lmsId, name: 'Free', email: `free-${Date.now()}@e.com`, password: 'x', status: 'active' });
    const freeRes = await commerce.enrollFree(String(freeStudent._id), String(lmsId), domain, { monetizationPlanId: freePlanId });
    assert.strictEqual(freeRes.totalCharge, 0, 'free = $0');
    const freeAccess = await canAccessCourse(lmsId, String(freeStudent._id), courseId);
    assert.ok(freeAccess.allowed, 'free student has access');
    const freeTxn = await StudentTransaction.findOne({ LMS_ID: lmsId, Student_ID: freeStudent._id });
    assert.ok(freeTxn && freeTxn.amountSpent === 0 && freeTxn.GatewayType === 'free', '$0 free transaction');
    console.log('  ✓ 9. free enrol');

    // 10. Commerce disabled → checkout + cart add are blocked, catalog strips prices.
    await LmsConfiguration.updateOne({ LMS_ID: lmsId }, { Meta_Data: { commerce: { enabled: false } } });
    const offDetail = await catalogService.getCourseDetail(domain, courseId, studentId, lmsId);
    assert.strictEqual(offDetail.plans.length, 0, 'prices stripped when commerce off');
    let blocked = false;
    try {
      await commerce.initiateCheckout(String(freeStudent._id), String(lmsId), domain, {
        items: [{ monetizationPlanId: paidPlanId }],
        gatewayType: 'MockAdapter'
      });
    } catch (err) {
      blocked = /commerce is disabled/i.test(err.message);
    }
    assert.ok(blocked, 'checkout blocked when commerce disabled');
    console.log('  ✓ 10. commerce-disabled guard');

    console.log('\n✅ Buying-flow E2E passed!\n');
  } finally {
    await cleanup();
    await mongoose.disconnect();
  }
};

run().catch((err) => {
  console.error('\n❌ E2E failed:', err.message);
  console.error(err);
  process.exit(1);
});
