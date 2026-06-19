/**
 * Buy-eligibility resolver (Feature 1, Decision 5).
 *
 * Given a purchasable asset (Course / Bundle / Category / Platform) and the
 * student's enrollments + cart, resolve the state the storefront buy box should
 * render — so a student is NEVER offered to pay again for content they already
 * have active access to.
 *
 *   active   → direct active enrollment for THIS asset      → "Go to course"
 *   covered  → active access via a broader plan (Bundle/    → "Included → Go to course"
 *              Category/Platform) but not bought directly
 *   expired  → a direct enrollment for this asset has lapsed → "Renew"
 *   in_cart  → one of this asset's plans is already in cart  → "In cart"
 *   none     → no access                                     → price + Add to cart / Buy now / Enroll free
 *
 * Reuses the access contract from courseAccessService (loadActiveEnrollments +
 * the Course/Bundle/Category/Platform resolution rules).
 */

const { isActive } = require('./courseAccessService');
const { findEnrollmentsByStudent } = require('../models/enrollment');
const { findBundlesByIds, findBundlesByLMS } = require('../models/bundle');
const { findCourseById } = require('../models/courseModel');
const { findCartByStudent } = require('../models/cart');

const idStr = (value) => String(value && value._id ? value._id : value);

/**
 * Does a set of enrollments grant the given asset? Returns the granting
 * asset_type ('Course'|'Bundle'|'Category'|'Platform') or null.
 *
 * `ctx` may carry preloaded { bundles, courseById } to avoid per-asset queries
 * in batch mode.
 */
const enrollmentsGrantAsset = async (lmsId, enrollments, assetType, assetId, ctx = {}) => {
  if (!enrollments || enrollments.length === 0) {
    return null;
  }

  // A Platform grant covers everything.
  if (enrollments.some((e) => e.asset_type === 'Platform')) {
    return 'Platform';
  }

  if (assetType === 'Platform') {
    return null; // only a Platform enrollment (handled above) grants Platform
  }

  const target = String(assetId);

  if (assetType === 'Course') {
    if (enrollments.some((e) => e.asset_type === 'Course' && idStr(e.asset_id) === target)) {
      return 'Course';
    }

    const bundleIds = enrollments
      .filter((e) => e.asset_type === 'Bundle' && e.asset_id)
      .map((e) => e.asset_id);
    if (bundleIds.length > 0) {
      const bundles = ctx.bundles
        ? ctx.bundles.filter((b) => bundleIds.some((id) => idStr(id) === idStr(b._id)))
        : await findBundlesByIds(lmsId, bundleIds);
      if (bundles.some((b) => (b.Courses || []).some((c) => idStr(c) === target))) {
        return 'Bundle';
      }
    }

    const categoryIds = enrollments
      .filter((e) => e.asset_type === 'Category' && e.asset_id)
      .map((e) => idStr(e.asset_id));
    if (categoryIds.length > 0) {
      const course = (ctx.courseById && ctx.courseById.get(target)) || (await findCourseById(lmsId, assetId));
      const courseCategory = course && course.Category_ID ? idStr(course.Category_ID) : null;
      if (courseCategory && categoryIds.includes(courseCategory)) {
        return 'Category';
      }
    }
    return null;
  }

  if (assetType === 'Bundle') {
    return enrollments.some((e) => e.asset_type === 'Bundle' && idStr(e.asset_id) === target) ? 'Bundle' : null;
  }

  if (assetType === 'Category') {
    return enrollments.some((e) => e.asset_type === 'Category' && idStr(e.asset_id) === target) ? 'Category' : null;
  }

  return null;
};

/**
 * Build a shared resolution context once (enrollments, cart, bundles) so a whole
 * catalog page can be resolved without per-item DB round-trips.
 */
const buildEligibilityContext = async (lmsId, studentId) => {
  if (!studentId) {
    return { enrollments: [], active: [], cartPlanIds: new Set(), bundles: [], courseById: new Map() };
  }

  const [enrollments, cart, bundles] = await Promise.all([
    findEnrollmentsByStudent(lmsId, studentId),
    findCartByStudent(lmsId, studentId),
    findBundlesByLMS(lmsId)
  ]);

  return {
    enrollments,
    active: enrollments.filter(isActive),
    cartPlanIds: new Set((cart && cart.items ? cart.items : []).map((i) => idStr(i.monetizationPlanId))),
    bundles,
    courseById: new Map()
  };
};

/**
 * Resolve buy state for a single asset.
 *
 * @param {object} args
 * @param {string} args.assetType
 * @param {string} args.assetId
 * @param {Array}  [args.plans]  - the asset's active monetization plans (to detect in_cart)
 * @param {object} [args.context] - a shared context from buildEligibilityContext
 * @param {object} [args.course]  - the course doc (Category populated), to skip a lookup
 */
const resolveAssetEligibility = async (lmsId, studentId, { assetType, assetId, plans = [], context, course }) => {
  if (!studentId) {
    return { state: 'none', via: null, activeEnrollmentExpiresAt: null };
  }

  const ctx = context || (await buildEligibilityContext(lmsId, studentId));
  if (course) {
    ctx.courseById = ctx.courseById || new Map();
    ctx.courseById.set(String(assetId), course);
  }

  const activeVia = await enrollmentsGrantAsset(lmsId, ctx.active, assetType, assetId, ctx);

  let state;
  let via = null;
  let activeEnrollmentExpiresAt = null;

  if (activeVia) {
    via = activeVia;
    if (activeVia === assetType) {
      state = 'active';
      const match = ctx.active.find(
        (e) => e.asset_type === assetType && (assetType === 'Platform' || idStr(e.asset_id) === String(assetId))
      );
      activeEnrollmentExpiresAt = match ? match.Expires_At || null : null;
    } else {
      state = 'covered';
    }
  } else {
    // Did a DIRECT enrollment for this asset lapse? → expired (renewable).
    const expiredVia = await enrollmentsGrantAsset(lmsId, ctx.enrollments, assetType, assetId, ctx);
    state = expiredVia === assetType ? 'expired' : 'none';
  }

  // In-cart overrides any buyable state.
  if (state === 'none' || state === 'expired') {
    const planIds = (plans || []).map((p) => idStr(p._id || p.id || p));
    if (planIds.some((id) => ctx.cartPlanIds.has(id))) {
      state = 'in_cart';
    }
  }

  return { state, via, activeEnrollmentExpiresAt };
};

module.exports = {
  buildEligibilityContext,
  resolveAssetEligibility,
  enrollmentsGrantAsset
};
