/**
 * End-to-end verification for Feature 2 — Monetization & Access (Decisions 11–16).
 *
 * Drives the real services against MongoDB on an isolated, throwaway tenant.
 * Run with:  PAYMENT_SANDBOX_MODE=true node tests/monetizationAccess.e2e.js
 *
 * Covers: D13 expiry (locked-but-visible + progress), D14 extension window +
 * admin notification + approve-restores-access, D16 coupon total/per-student caps
 * + validity window + refund-release, D11 duplicate-tier guard.
 */

process.env.PAYMENT_SANDBOX_MODE = process.env.PAYMENT_SANDBOX_MODE || 'true';

const assert = require('assert');
const mongoose = require('mongoose');

const run = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sebayt';
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });

  const { LmsConfiguration } = require('../models/lmsConfiguration');
  const { Course } = require('../models/courseModel');
  const { Bundle, findPublishedBundlesByLMS } = require('../models/bundle');
  const { Category } = require('../models/category');
  const { MonetizationPlan } = require('../models/monetizationPlan');
  const { Admin } = require('../models/admin');
  const { Student } = require('../models/student');
  const { Coupon } = require('../models/coupon');
  const { ClientPaymentGateway } = require('../models/clientPaymentGateway');
  const { Notification } = require('../models/notification');
  const { Enrollment } = require('../models/enrollment');
  const { StudentTransaction, findByGatewayTransactionId } = require('../models/studentTransaction');
  const { Cart } = require('../models/cart');
  const { ExtensionRequest } = require('../models/extensionRequest');

  const domain = `e2e-mon-${Date.now()}`;
  let lmsId = null;
  let adminId = null;

  const cleanup = async () => {
    if (lmsId) {
      await Promise.all([
        Course.deleteMany({ LMS_ID: lmsId }),
        Bundle.deleteMany({ LMS_ID: lmsId }),
        Category.deleteMany({ LMS_ID: lmsId }),
        MonetizationPlan.deleteMany({ LMS_ID: lmsId }),
        Coupon.deleteMany({ LMS_ID: lmsId }),
        ClientPaymentGateway.deleteMany({ LMS_ID: lmsId }),
        Notification.deleteMany({ LMS_ID: lmsId }),
        Enrollment.deleteMany({ LMS_ID: lmsId }),
        StudentTransaction.deleteMany({ LMS_ID: lmsId }),
        Cart.deleteMany({ LMS_ID: lmsId }),
        Student.deleteMany({ LMS_ID: lmsId }),
        ExtensionRequest.deleteMany({ LMS_ID: lmsId })
      ]);
      await LmsConfiguration.deleteOne({ LMS_ID: lmsId });
    }
    if (adminId) await Admin.deleteOne({ _id: adminId });
  };

  try {
    const id = new mongoose.Types.ObjectId();
    lmsId = id;
    await LmsConfiguration.create({
      _id: id, LMS_ID: id, subdomain: domain, LMS_Name: 'E2E Mon', Currency: 'USD',
      Meta_Data: { commerce: { enabled: true } }
    });
    const admin = await Admin.create({
      Name: 'Owner', Email: `mon-owner-${Date.now()}@e.com`, Password: 'x',
      Membership: [{ LMS_ID: id, Account_type: 'owner' }]
    });
    adminId = admin._id;
    await ClientPaymentGateway.create({ LMS_ID: id, GatewayType: 'MockAdapter', isActive: true, credentials: { k: 1 } });

    const mkCourse = (title) => Course.create({
      LMS_ID: id,
      Title: title,
      status: 'Published',
      Sections: [{ Section_Title: 'S1', Section_Type: 'Content' }]
    });
    const [courseA, courseB, courseC] = await Promise.all([mkCourse('A'), mkCourse('B'), mkCourse('C')]);
    const category = await Category.create({
      LMS_ID: id,
      Category_Name: 'E2E Category'
    });
    courseA.Category_ID = category._id;
    await courseA.save();
    const mkPlan = (course) => MonetizationPlan.create({
      LMS_ID: id, asset_type: 'Course', asset_id: course._id, monetization_type: 'ONE_TIME',
      price: 100, default_policy: { type: 'LIFETIME' }
    });
    const [planA, planB, planC] = await Promise.all([mkPlan(courseA), mkPlan(courseB), mkPlan(courseC)]);
    planA.default_policy = {
      type: 'EXPIRES_AFTER_X',
      duration_days: 30,
      allow_extension_request: true
    };
    await planA.save();
    const [categoryPlan, platformPlan] = await Promise.all([
      MonetizationPlan.create({
        LMS_ID: id,
        asset_type: 'Category',
        asset_id: category._id,
        monetization_type: 'ONE_TIME',
        price: 150,
        default_policy: { type: 'LIFETIME' }
      }),
      MonetizationPlan.create({
        LMS_ID: id,
        asset_type: 'Platform',
        asset_id: null,
        monetization_type: 'ONE_TIME',
        price: 250,
        default_policy: { type: 'LIFETIME' }
      })
    ]);

    const learningService = require('../services/learningService');
    const courseService = require('../services/courseService');
    const bundleService = require('../services/bundleService');
    const extensionService = require('../services/extensionRequestService');
    const commerce = require('../services/studentCommerceService');
    const couponService = require('../services/couponService');
    const commerceService = require('../services/commerceService');
    const refundService = require('../services/refundService');
    const { canAccessCourse } = require('../services/courseAccessService');

    const pricingCoverage = await courseService.getCoursePricingCoverage(
      String(adminId),
      String(id),
      String(courseA._id)
    );
    assert.ok(
      pricingCoverage.plans.some((plan) => String(plan.id) === String(planA._id)),
      'course builder discovers an existing direct pricing plan'
    );
    assert.ok(
      pricingCoverage.plans.some((plan) => String(plan.id) === String(categoryPlan._id)),
      'course builder discovers the course category plan'
    );
    assert.ok(
      pricingCoverage.plans.some((plan) => String(plan.id) === String(platformPlan._id)),
      'course builder discovers platform access'
    );
    const publishStatus = await courseService.getCoursePublishStatus(
      String(adminId),
      String(id),
      String(courseA._id)
    );
    assert.strictEqual(
      publishStatus.checks.find((check) => check.key === 'plan').ok,
      true,
      'category/platform coverage satisfies the publish pricing check'
    );

    // ── Guided bundle authoring: draft → plan → publish ──
    const bundle = await bundleService.createBundleForLms(
      String(adminId),
      String(id),
      { name: 'A + B Track', courseIds: [String(courseA._id), String(courseB._id)] }
    );
    assert.strictEqual(bundle.status, 'Draft', 'new bundles start as drafts');

    const bundleBeforePlan = await bundleService.getBundlePublishStatus(
      String(adminId),
      String(id),
      String(bundle.id)
    );
    assert.strictEqual(
      bundleBeforePlan.checks.find((check) => check.key === 'plan').ok,
      false,
      'bundle publishing requires a direct pricing plan'
    );

    const bundlePlan = await MonetizationPlan.create({
      LMS_ID: id,
      asset_type: 'Bundle',
      asset_id: bundle.id,
      monetization_type: 'ONE_TIME',
      price: 175,
      default_policy: { type: 'LIFETIME' }
    });
    const bundleCoverage = await bundleService.getBundlePricingCoverage(
      String(adminId),
      String(id),
      String(bundle.id)
    );
    assert.ok(
      bundleCoverage.plans.some((plan) => String(plan.id) === String(bundlePlan._id)),
      'bundle builder discovers its pricing plan'
    );

    const publishedBundle = await bundleService.setBundleStatus(
      String(adminId),
      String(id),
      String(bundle.id),
      'Published'
    );
    assert.strictEqual(publishedBundle.status, 'Published');
    const publicBundles = await findPublishedBundlesByLMS(id);
    assert.ok(
      publicBundles.some((item) => String(item._id) === String(bundle.id)),
      'published bundle appears in public bundle queries'
    );

    const draftCourse = await Course.create({
      LMS_ID: id,
      Title: 'Not ready',
      status: 'Draft',
      Sections: [{ Section_Title: 'S1', Section_Type: 'Content' }]
    });
    const blockedBundle = await bundleService.createBundleForLms(
      String(adminId),
      String(id),
      { name: 'Blocked bundle', courseIds: [String(draftCourse._id)] }
    );
    await MonetizationPlan.create({
      LMS_ID: id,
      asset_type: 'Bundle',
      asset_id: blockedBundle.id,
      monetization_type: 'ONE_TIME',
      price: 20,
      default_policy: { type: 'LIFETIME' }
    });
    await assert.rejects(
      () =>
        bundleService.setBundleStatus(
          String(adminId),
          String(id),
          String(blockedBundle.id),
          'Published'
        ),
      (error) =>
        error.status === 422 &&
        error.checks.some((check) => check.key === 'published-courses' && !check.ok),
      'bundle publishing is blocked until all included courses are published'
    );
    await bundleService.deleteBundleForLms(
      String(adminId),
      String(id),
      String(blockedBundle.id)
    );
    assert.strictEqual(
      await MonetizationPlan.countDocuments({
        LMS_ID: id,
        asset_type: 'Bundle',
        asset_id: blockedBundle.id
      }),
      0,
      'deleting a draft bundle also removes its unused pricing plans'
    );
    console.log('  ✓ guided bundle draft, pricing, and publish checks');

    // ── D13: expiry — locked but visible + progress retained ──
    const studentE = await Student.create({ LMS_ID: id, name: 'Exp', email: `exp-${Date.now()}@e.com`, password: 'x', status: 'active' });
    const expiredEnrollment = await Enrollment.create({
      LMS_ID: id, Student_ID: studentE._id, Date_Of_Enrollment: new Date(),
      Monetization_Plan_ID: planA._id, asset_type: 'Course', asset_id: courseA._id,
      Expires_At: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000) // expired 5 days ago
    });

    const myCourses = await learningService.listMyCourses(id, String(studentE._id));
    const aCard = myCourses.find((c) => String(c.id) === String(courseA._id));
    assert.ok(aCard, 'expired course still appears in My Learning');
    assert.strictEqual(aCard.accessState, 'expired', 'card marked expired');
    assert.ok(aCard.enrollmentId, 'card carries enrollmentId for extension');

    const learn = await learningService.getCourseForLearning(id, String(studentE._id), String(courseA._id));
    assert.strictEqual(learn.accessState, 'expired', 'player payload is expired (not 403)');
    assert.ok(learn.sections.every((s) => s.resource === null), 'resources locked when expired');
    assert.ok(learn.renew && learn.renew.enrollmentId, 'renew hint present');
    console.log('  ✓ D13: expired course visible + locked + renewable');

    // ── D14: extension window + notification + approve restores access ──
    // A fixed-term purchase can request immediately, even well before expiry.
    await Enrollment.updateOne({ _id: expiredEnrollment._id }, { Expires_At: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000) });
    const extensionContext = await extensionService.getEnrollmentExtensionContext(
      String(studentE._id),
      String(id),
      await Enrollment.findById(expiredEnrollment._id)
    );
    assert.ok(extensionContext && extensionContext.enabled, 'course page exposes extension option');
    assert.strictEqual(extensionContext.canRequest, true, 'request button is enabled after purchase');
    const catalogService = require('../services/catalogService');
    const coursePage = await catalogService.getCourseDetail(
      domain,
      String(courseA._id),
      String(studentE._id),
      String(id)
    );
    assert.ok(coursePage.extension, 'course detail payload includes extension state');
    assert.strictEqual(coursePage.extension.canRequest, true, 'post-purchase course page shows request button');
    const req = await extensionService.submitExtensionRequest(String(studentE._id), String(id), { enrollmentId: String(expiredEnrollment._id), message: 'need more time' });
    assert.strictEqual(req.status, 'PENDING', 'request created');
    const pendingContext = await extensionService.getEnrollmentExtensionContext(
      String(studentE._id),
      String(id),
      await Enrollment.findById(expiredEnrollment._id)
    );
    assert.strictEqual(pendingContext.canRequest, false, 'duplicate request button is disabled');
    assert.strictEqual(pendingContext.reason, 'pending', 'course page shows the pending state');
    const extNotes = await Notification.find({ LMS_ID: id, type: 'extension_request' });
    assert.ok(extNotes.length >= 1, 'admin notified of extension request');

    // Approve with a future date → access restored.
    const newExpiry = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    await extensionService.reviewExtensionRequest(String(adminId), String(id), { requestId: req.id, action: 'APPROVE', newExpiresAt: newExpiry.toISOString() });
    const restored = await canAccessCourse(id, String(studentE._id), String(courseA._id));
    assert.ok(restored.allowed, 'access restored after approval');
    console.log('  ✓ D14: post-purchase request + admin notification + approval');

    // ── D16: coupon caps + validity + refund release ──
    const studentC = await Student.create({ LMS_ID: id, name: 'Coup', email: `coup-${Date.now()}@e.com`, password: 'x', status: 'active' });
    const sid = String(studentC._id);
    await Coupon.create({ LMS_ID: id, coupon_name: 'CAPTOTAL', coupon_type: 'percentage', discount_Value: 10, Monetization_plans_IDs: [], Minimum_Activation: 0, usageLimit: 1 });
    await Coupon.create({ LMS_ID: id, coupon_name: 'CAPSTU', coupon_type: 'percentage', discount_Value: 10, Monetization_plans_IDs: [], perStudentLimit: 1 });
    await Coupon.create({ LMS_ID: id, coupon_name: 'EXPIRED', coupon_type: 'percentage', discount_Value: 10, Monetization_plans_IDs: [], validUntil: new Date(Date.now() - 24 * 60 * 60 * 1000) });

    // Redeem CAPTOTAL on course A.
    const buyA = await commerce.initiateCheckout(sid, String(id), domain, { items: [{ monetizationPlanId: String(planA._id) }], gatewayType: 'MockAdapter', couponName: 'CAPTOTAL' });
    assert.strictEqual(buyA.status, 'completed', 'first CAPTOTAL redemption completes');

    // Second use of CAPTOTAL (on course B) → limit reached.
    let diff = await commerce.validateCheckout(sid, String(id), domain, { items: [{ monetizationPlanId: String(planB._id), price: 100 }], couponName: 'CAPTOTAL' });
    assert.strictEqual(diff.coupon.issue, 'coupon_limit_reached', 'total cap blocks 2nd redemption');

    // Refund the first redemption → coupon usable again.
    const aTxns = await findByGatewayTransactionId(buyA.gatewayTransactionId);
    await refundService.refundTransaction(String(adminId), String(id), String(aTxns[0]._id), { reason: 'test' });
    diff = await commerce.validateCheckout(sid, String(id), domain, { items: [{ monetizationPlanId: String(planB._id), price: 100 }], couponName: 'CAPTOTAL' });
    assert.ok(diff.coupon.ok, 'refund released the redemption — coupon usable again');
    console.log('  ✓ D16: total cap enforced + released on refund');

    // Per-student cap: redeem CAPSTU on B, then it is blocked for the same student on C.
    const buyB = await commerce.initiateCheckout(sid, String(id), domain, { items: [{ monetizationPlanId: String(planB._id) }], gatewayType: 'MockAdapter', couponName: 'CAPSTU' });
    assert.strictEqual(buyB.status, 'completed', 'CAPSTU first use completes');
    diff = await commerce.validateCheckout(sid, String(id), domain, { items: [{ monetizationPlanId: String(planC._id), price: 100 }], couponName: 'CAPSTU' });
    assert.strictEqual(diff.coupon.issue, 'coupon_already_used', 'per-student cap blocks same student');

    // Validity window: expired coupon.
    diff = await commerce.validateCheckout(sid, String(id), domain, { items: [{ monetizationPlanId: String(planC._id), price: 100 }], couponName: 'EXPIRED' });
    assert.strictEqual(diff.coupon.issue, 'coupon_expired', 'expired validity window blocked');
    console.log('  ✓ D16: per-student cap + validity window');

    // ── D11: duplicate-tier guard ──
    let dupeBlocked = false;
    try {
      await commerceService.createMonetizationPlan(String(adminId), String(id), {
        asset_type: 'Course', asset_id: String(courseC._id), monetization_type: 'ONE_TIME',
        price: 100, default_policy: { type: 'LIFETIME' }
      });
    } catch (e) { dupeBlocked = /identical plan/i.test(e.message); }
    assert.ok(dupeBlocked, 'duplicate identical tier rejected (409)');
    console.log('  ✓ D11: duplicate-tier guard');

    console.log('\n✅ Monetization & Access E2E passed!\n');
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
