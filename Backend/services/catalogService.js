/**
 * Public storefront catalog (Feature 1, Decision 7).
 *
 * Exposes courses / bundles / categories / platform plans with prices and — when
 * a student token is present — per-item buy eligibility (Decision 5). All reads
 * resolve the LMS by domain. When commerce is disabled for the tenant (Decision 1)
 * prices and plans are stripped, leaving a browse-only catalog.
 */

const createError = require('http-errors');
const { resolveLmsByDomain } = require('./studentService');
const {
  findCoursesByLMS,
  findPublishedCoursesByLMS,
  findCourseById,
  findCoursesByIds
} = require('../models/courseModel');
const { findCategoriesByLMS, findCategoryById } = require('../models/category');
const { findInstructorsByLMS, findInstructorById } = require('../models/instructor');
const { findMediaFilesByIds } = require('../models/mediaFileModel');
const { findProgress } = require('../models/courseProgress');
const {
  findActiveIssuedCertByStudentAndCourse
} = require('../models/issuedCertificate');
const { signContentUrl } = require('../utils/signedContentUrl');
const {
  findPublishedBundlesByLMS,
  findBundleById
} = require('../models/bundle');
const {
  findActiveMonetizationPlansByLms,
  findMonetizationPlansByAsset,
  findActivePlansByAssetType
} = require('../models/monetizationPlan');
const { buildEligibilityContext, resolveAssetEligibility } = require('./buyEligibilityService');
const { getEnrollmentExtensionContext } = require('./extensionRequestService');
const { isCommerceEnabled } = require('../utils/commerce');

const idStr = (value) => String(value && value._id ? value._id : value);

// Human-readable access label, honest about timed access (Decision 8 — never
// implies recurring billing).
const accessLabel = (plan) => {
  const policy = plan.default_policy;
  if (!policy || !policy.type || policy.type === 'LIFETIME') {
    return 'Lifetime access';
  }
  if (policy.type === 'EXPIRES_AFTER_X') {
    const days = policy.duration_days || 0;
    return `${days} day${days === 1 ? '' : 's'} of access`;
  }
  if (policy.type === 'ENDS_ON_DATE' && policy.fixed_end_date) {
    return `Access until ${new Date(policy.fixed_end_date).toISOString().slice(0, 10)}`;
  }
  return 'Lifetime access';
};

const serializePlan = (plan) => ({
  id: idStr(plan._id),
  name: plan.name || null,
  assetType: plan.asset_type,
  assetId: plan.asset_id ? idStr(plan.asset_id) : null,
  monetizationType: plan.monetization_type,
  price: plan.price,
  isFree: !plan.price || plan.price <= 0,
  accessLabel: accessLabel(plan),
  policyType: plan.default_policy ? plan.default_policy.type : 'LIFETIME'
});

const cheapest = (plans) =>
  plans.reduce((min, p) => (min === null || p.price < min.price ? p : min), null);

const sectionTypeCounts = (sections = []) =>
  sections.reduce((counts, section) => {
    counts[section.Section_Type] = (counts[section.Section_Type] || 0) + 1;
    return counts;
  }, {});

const mediaDurationMap = async (lmsId, courses) => {
  const ids = courses.flatMap((course) =>
    (course.Sections || [])
      .filter((section) => section.Section_Type === 'Video' && section.Resource_ID)
      .map((section) => section.Resource_ID)
  );
  if (ids.length === 0) {
    return new Map();
  }
  const media = await findMediaFilesByIds(lmsId, ids);
  return new Map(media.map((item) => [idStr(item._id), item.Duration_Seconds ?? null]));
};

const sumCourseDuration = (course, durationMap) =>
  (course.Sections || []).reduce(
    (total, section) => total + (durationMap.get(idStr(section.Resource_ID)) || 0),
    0
  );

// Resolve the active student context, only if the token's LMS matches this tenant.
const resolveStudentContext = async (lms, studentId, studentLmsId) => {
  const effectiveStudentId =
    studentId && String(studentLmsId) === String(lms.LMS_ID) ? studentId : null;
  const context = await buildEligibilityContext(lms.LMS_ID, effectiveStudentId);
  return { studentId: effectiveStudentId, context };
};

// ── GET /api/lms/:domain/catalog ──

const listCatalog = async (domain, studentId, studentLmsId) => {
  const lms = await resolveLmsByDomain(domain);
  const commerceEnabled = isCommerceEnabled(lms);
  const lmsId = lms.LMS_ID;

  const [courses, categories, instructors, bundles, plans] = await Promise.all([
    findPublishedCoursesByLMS(lmsId),
    findCategoriesByLMS(lmsId),
    findInstructorsByLMS(lmsId),
    findPublishedBundlesByLMS(lmsId),
    commerceEnabled ? findActiveMonetizationPlansByLms(lmsId) : Promise.resolve([])
  ]);

  const plansByAsset = new Map();
  const platformPlans = [];
  for (const plan of plans) {
    if (plan.asset_type === 'Platform') {
      platformPlans.push(plan);
      continue;
    }
    const key = `${plan.asset_type}:${idStr(plan.asset_id)}`;
    if (!plansByAsset.has(key)) plansByAsset.set(key, []);
    plansByAsset.get(key).push(plan);
  }

  const { studentId: sid, context } = await resolveStudentContext(lms, studentId, studentLmsId);
  const durationMap = await mediaDurationMap(lmsId, courses);
  if (context && context.courseById) {
    courses.forEach((c) => context.courseById.set(idStr(c._id), c));
  }

  const decorate = async (assetType, asset, assetPlans) => {
    const planList = commerceEnabled ? assetPlans || [] : [];
    const base = {
      plans: planList.map(serializePlan),
      cheapestPrice: planList.length ? cheapest(planList).price : null,
      eligibility: null
    };
    if (sid && commerceEnabled) {
      base.eligibility = await resolveAssetEligibility(lmsId, sid, {
        assetType,
        assetId: idStr(asset._id),
        plans: planList,
        context,
        course: assetType === 'Course' ? asset : undefined
      });
    }
    return base;
  };

  const courseCards = await Promise.all(
    courses.map(async (course) => ({
      id: idStr(course._id),
      title: course.Title,
      description: course.Description || '',
      thumbnail: course.Thumbnail || '',
      category: course.Category_ID ? course.Category_ID.Category_Name || '' : '',
      categoryId: course.Category_ID ? idStr(course.Category_ID) : null,
      instructor: course.Instructor_ID ? course.Instructor_ID.Name || '' : '',
      instructorId: course.Instructor_ID ? idStr(course.Instructor_ID) : null,
      instructorPhoto: course.Instructor_ID ? course.Instructor_ID.Photo || '' : '',
      publishedAt: course.Published_at || course.Date_added || course.createdAt,
      lessons: (course.Sections || []).length,
      sectionTypes: sectionTypeCounts(course.Sections),
      videoDurationSeconds: sumCourseDuration(course, durationMap),
      hasCertificate: Boolean(course.Certificate_Template_ID),
      ...(await decorate('Course', course, plansByAsset.get(`Course:${idStr(course._id)}`)))
    }))
  );

  const bundleCards = await Promise.all(
    bundles.map(async (bundle) => ({
      id: idStr(bundle._id),
      name: bundle.Bundle_name,
      courseCount: (bundle.Courses || []).length,
      ...(await decorate('Bundle', bundle, plansByAsset.get(`Bundle:${idStr(bundle._id)}`)))
    }))
  );

  const categoryCards = await Promise.all(
    categories.map(async (category) => ({
      id: idStr(category._id),
      name: category.Category_Name,
      photo: category.Photo || '',
      ...(await decorate('Category', category, plansByAsset.get(`Category:${idStr(category._id)}`)))
    }))
  );

  let platform = null;
  if (commerceEnabled && platformPlans.length > 0) {
    platform = {
      plans: platformPlans.map(serializePlan),
      cheapestPrice: cheapest(platformPlans).price,
      eligibility: sid
        ? await resolveAssetEligibility(lmsId, sid, {
            assetType: 'Platform',
            assetId: null,
            plans: platformPlans,
            context
          })
        : null
    };
  }

  return {
    commerceEnabled,
    currency: lms.Currency || 'USD',
    courses: courseCards,
    bundles: bundleCards,
    categories: categoryCards,
    instructors: instructors.map((i) => ({
      id: idStr(i._id),
      name: i.Name,
      photo: i.Photo || '',
      description: i.Description || ''
    })),
    platform
  };
};

// Resolve broader plans that grant a course — for the course-page upsell.
const resolveUpsells = async (lmsId, course, context, sid) => {
  const courseId = idStr(course._id);
  const result = [];

  // Bundles containing this course.
  const bundles =
    (context && context.bundles) || (await findPublishedBundlesByLMS(lmsId));
  for (const bundle of bundles) {
    if (bundle.status && bundle.status !== 'Published') continue;
    if (!(bundle.Courses || []).some((c) => idStr(c) === courseId)) continue;
    const plans = await findMonetizationPlansByAsset(lmsId, 'Bundle', bundle._id);
    if (plans.length === 0) continue;
    const elig = sid
      ? await resolveAssetEligibility(lmsId, sid, { assetType: 'Bundle', assetId: idStr(bundle._id), plans, context })
      : null;
    if (elig && (elig.state === 'active' || elig.state === 'covered')) continue;
    result.push({
      type: 'Bundle',
      id: idStr(bundle._id),
      name: bundle.Bundle_name,
      courseCount: (bundle.Courses || []).length,
      cheapestPrice: cheapest(plans).price,
      plans: plans.map(serializePlan)
    });
  }

  // The course's category.
  const categoryId = course.Category_ID ? idStr(course.Category_ID) : null;
  if (categoryId) {
    const plans = await findMonetizationPlansByAsset(lmsId, 'Category', categoryId);
    if (plans.length > 0) {
      const elig = sid
        ? await resolveAssetEligibility(lmsId, sid, { assetType: 'Category', assetId: categoryId, plans, context })
        : null;
      if (!elig || (elig.state !== 'active' && elig.state !== 'covered')) {
        result.push({
          type: 'Category',
          id: categoryId,
          name: course.Category_ID.Category_Name || 'Category',
          cheapestPrice: cheapest(plans).price,
          plans: plans.map(serializePlan)
        });
      }
    }
  }

  // Platform plans.
  const platformPlans = await findActivePlansByAssetType(lmsId, 'Platform');
  if (platformPlans.length > 0) {
    const elig = sid
      ? await resolveAssetEligibility(lmsId, sid, { assetType: 'Platform', assetId: null, plans: platformPlans, context })
      : null;
    if (!elig || (elig.state !== 'active' && elig.state !== 'covered')) {
      result.push({
        type: 'Platform',
        id: null,
        name: 'Platform access',
        cheapestPrice: cheapest(platformPlans).price,
        plans: platformPlans.map(serializePlan)
      });
    }
  }

  return result;
};

// ── GET /api/lms/:domain/courses/:courseId ──

const getCourseDetail = async (domain, courseId, studentId, studentLmsId) => {
  const lms = await resolveLmsByDomain(domain);
  const commerceEnabled = isCommerceEnabled(lms);
  const lmsId = lms.LMS_ID;

  const course = await findCourseById(lmsId, courseId);
  // Decision 17 — only Published courses are visible on the storefront.
  if (!course || course.status !== 'Published') {
    throw createError(404, 'Course not found');
  }

  // Decision 20 — surface prerequisite courses as info (not a buy-block).
  const prerequisiteCourses = (course.Prerequisites || []).length
    ? await findCoursesByIds(lmsId, course.Prerequisites)
    : [];

  const plans = commerceEnabled ? await findMonetizationPlansByAsset(lmsId, 'Course', courseId) : [];
  const { studentId: sid, context } = await resolveStudentContext(lms, studentId, studentLmsId);
  const durationMap = await mediaDurationMap(lmsId, [course]);

  let eligibility = null;
  let upsells = [];
  if (sid && commerceEnabled) {
    eligibility = await resolveAssetEligibility(lmsId, sid, {
      assetType: 'Course',
      assetId: courseId,
      plans,
      context,
      course
    });
  }
  if (commerceEnabled) {
    upsells = await resolveUpsells(lmsId, course, context, sid);
  }

  const progress = sid ? await findProgress(lmsId, sid, courseId) : null;
  const progressBySection = new Map(
    (progress?.sections || []).map((section) => [idStr(section.section_id), section])
  );
  const certificate = sid
    ? await findActiveIssuedCertByStudentAndCourse(lmsId, sid, courseId)
    : null;
  const directEnrollments = sid
    ? context.enrollments.filter(
        (enrollment) =>
          enrollment.asset_type === 'Course' && idStr(enrollment.asset_id) === String(courseId)
      )
    : [];
  const extensionEnrollments = directEnrollments.sort((left, right) => {
    const leftActive = !left.Expires_At || new Date(left.Expires_At).getTime() > Date.now();
    const rightActive = !right.Expires_At || new Date(right.Expires_At).getTime() > Date.now();
    if (leftActive !== rightActive) {
      return leftActive ? -1 : 1;
    }
    return new Date(right.Expires_At || 0).getTime() - new Date(left.Expires_At || 0).getTime();
  });
  let extension = null;
  for (const enrollment of extensionEnrollments) {
    extension = await getEnrollmentExtensionContext(sid, lmsId, enrollment);
    if (extension) {
      break;
    }
  }
  const sectionById = new Map((course.Sections || []).map((section) => [idStr(section._id), section]));

  return {
    commerceEnabled,
    currency: lms.Currency || 'USD',
    course: {
      id: idStr(course._id),
      title: course.Title,
      description: course.Description || '',
      thumbnail: course.Thumbnail || '',
      category: course.Category_ID ? course.Category_ID.Category_Name || '' : '',
      categoryId: course.Category_ID ? idStr(course.Category_ID) : null,
      publishedAt: course.Published_at || course.Date_added || course.createdAt,
      instructor: course.Instructor_ID
        ? {
            id: idStr(course.Instructor_ID),
            name: course.Instructor_ID.Name || '',
            photo: course.Instructor_ID.Photo || '',
            description: course.Instructor_ID.Description || ''
          }
        : null,
      hasCertificate: Boolean(course.Certificate_Template_ID),
      totalVideoDurationSeconds: sumCourseDuration(course, durationMap),
      sections: (course.Sections || []).map((s) => ({
        id: idStr(s._id),
        title: s.Section_Title,
        type: s.Section_Type,
        status: progressBySection.get(idStr(s._id))?.status || 'not_started',
        percent: progressBySection.get(idStr(s._id))?.percent || 0,
        durationSeconds:
          s.Section_Type === 'Video' ? durationMap.get(idStr(s.Resource_ID)) ?? null : null,
        prerequisites: (s.Section_Prerequisites || []).map((prerequisite) => {
          const required = sectionById.get(idStr(prerequisite.section_id));
          return {
            sectionId: idStr(prerequisite.section_id),
            title: required ? required.Section_Title : 'Earlier section',
            percentageOfCompletion: prerequisite.Precentage_Of_Completion || 0
          };
        })
      })),
      prerequisites: prerequisiteCourses.map((c) => ({ id: idStr(c._id), title: c.Title }))
    },
    plans: plans.map(serializePlan),
    cheapestPrice: plans.length ? cheapest(plans).price : null,
    eligibility,
    extension,
    upsells,
    learning: sid
      ? {
          percentComplete: progress ? progress.percent_complete : 0,
          completed: Boolean(progress && progress.completed),
          completedAt: progress?.completed_at || null,
          accessVia: eligibility?.via || null,
          expiresAt: eligibility?.activeEnrollmentExpiresAt || null
        }
      : null,
    certificate:
      certificate && certificate.status === 'issued'
        ? {
            id: idStr(certificate._id),
            serial: certificate.serial || '',
            issuedAt: certificate.issued_at,
            fileUrl: certificate.file_url
              ? signContentUrl('certificate', certificate._id).url
              : ''
          }
        : null
  };
};

// ── GET /api/lms/:domain/instructors/:instructorId ──

const getInstructorDetail = async (domain, instructorId, studentId, studentLmsId) => {
  const lms = await resolveLmsByDomain(domain);
  const instructor = await findInstructorById(lms.LMS_ID, instructorId);
  if (!instructor) {
    throw createError(404, 'Instructor not found');
  }

  const catalog = await listCatalog(domain, studentId, studentLmsId);
  return {
    instructor: {
      id: idStr(instructor._id),
      name: instructor.Name,
      photo: instructor.Photo || '',
      description: instructor.Description || ''
    },
    commerceEnabled: catalog.commerceEnabled,
    currency: catalog.currency,
    courses: catalog.courses.filter((course) => course.instructorId === idStr(instructor._id))
  };
};

// ── GET /api/lms/:domain/bundles/:bundleId ──

const getBundleDetail = async (domain, bundleId, studentId, studentLmsId) => {
  const lms = await resolveLmsByDomain(domain);
  const commerceEnabled = isCommerceEnabled(lms);
  const lmsId = lms.LMS_ID;

  const bundle = await findBundleById(lmsId, bundleId);
  if (!bundle || (bundle.status && bundle.status !== 'Published')) {
    throw createError(404, 'Bundle not found');
  }

  const courses = await findPublishedCoursesByLMS(lmsId);
  const memberCourses = courses.filter((c) => (bundle.Courses || []).some((id) => idStr(id) === idStr(c._id)));

  const plans = commerceEnabled ? await findMonetizationPlansByAsset(lmsId, 'Bundle', bundleId) : [];
  const { studentId: sid, context } = await resolveStudentContext(lms, studentId, studentLmsId);

  const eligibility =
    sid && commerceEnabled
      ? await resolveAssetEligibility(lmsId, sid, { assetType: 'Bundle', assetId: bundleId, plans, context })
      : null;

  return {
    commerceEnabled,
    currency: lms.Currency || 'USD',
    bundle: {
      id: idStr(bundle._id),
      name: bundle.Bundle_name,
      courses: memberCourses.map((c) => ({
        id: idStr(c._id),
        title: c.Title,
        thumbnail: c.Thumbnail || '',
        instructor: c.Instructor_ID ? c.Instructor_ID.Name || '' : ''
      }))
    },
    plans: plans.map(serializePlan),
    cheapestPrice: plans.length ? cheapest(plans).price : null,
    eligibility
  };
};

// ── GET /api/lms/:domain/categories/:categoryId ──

const getCategoryDetail = async (domain, categoryId, studentId, studentLmsId) => {
  const lms = await resolveLmsByDomain(domain);
  const commerceEnabled = isCommerceEnabled(lms);
  const lmsId = lms.LMS_ID;

  const category = await findCategoryById(lmsId, categoryId);
  if (!category) {
    throw createError(404, 'Category not found');
  }

  const [courses, allPlans] = await Promise.all([
    findPublishedCoursesByLMS(lmsId),
    commerceEnabled ? findActiveMonetizationPlansByLms(lmsId) : Promise.resolve([])
  ]);
  const categoryCourses = courses.filter(
    (c) => c.Category_ID && idStr(c.Category_ID) === String(categoryId)
  );

  const plansByCourse = new Map();
  for (const plan of allPlans) {
    if (plan.asset_type !== 'Course') continue;
    const key = idStr(plan.asset_id);
    if (!plansByCourse.has(key)) plansByCourse.set(key, []);
    plansByCourse.get(key).push(plan);
  }

  const plans = commerceEnabled ? await findMonetizationPlansByAsset(lmsId, 'Category', categoryId) : [];
  const { studentId: sid, context } = await resolveStudentContext(lms, studentId, studentLmsId);
  const durationMap = await mediaDurationMap(lmsId, categoryCourses);
  if (context && context.courseById) {
    categoryCourses.forEach((course) => context.courseById.set(idStr(course._id), course));
  }

  const eligibility =
    sid && commerceEnabled
      ? await resolveAssetEligibility(lmsId, sid, { assetType: 'Category', assetId: categoryId, plans, context })
      : null;
  const courseCards = await Promise.all(
    categoryCourses.map(async (course) => {
      const coursePlans = plansByCourse.get(idStr(course._id)) || [];
      const courseEligibility =
        sid && commerceEnabled
          ? await resolveAssetEligibility(lmsId, sid, {
              assetType: 'Course',
              assetId: idStr(course._id),
              plans: coursePlans,
              context,
              course
            })
          : null;

      return {
        id: idStr(course._id),
        title: course.Title,
        description: course.Description || '',
        thumbnail: course.Thumbnail || '',
        category: category.Category_Name,
        categoryId: idStr(category._id),
        instructor: course.Instructor_ID ? course.Instructor_ID.Name || '' : '',
        instructorId: course.Instructor_ID ? idStr(course.Instructor_ID) : null,
        instructorPhoto: course.Instructor_ID ? course.Instructor_ID.Photo || '' : '',
        publishedAt: course.Published_at || course.Date_added || course.createdAt,
        lessons: (course.Sections || []).length,
        sectionTypes: sectionTypeCounts(course.Sections),
        videoDurationSeconds: sumCourseDuration(course, durationMap),
        hasCertificate: Boolean(course.Certificate_Template_ID),
        plans: coursePlans.map(serializePlan),
        cheapestPrice: coursePlans.length ? cheapest(coursePlans).price : null,
        eligibility: courseEligibility
      };
    })
  );

  return {
    commerceEnabled,
    currency: lms.Currency || 'USD',
    category: {
      id: idStr(category._id),
      name: category.Category_Name,
      photo: category.Photo || '',
      courses: courseCards
    },
    plans: plans.map(serializePlan),
    cheapestPrice: plans.length ? cheapest(plans).price : null,
    eligibility
  };
};

// ── GET /api/lms/:domain/pricing ──

const getPricing = async (domain, studentId, studentLmsId) => {
  const lms = await resolveLmsByDomain(domain);
  const commerceEnabled = isCommerceEnabled(lms);
  const lmsId = lms.LMS_ID;

  if (!commerceEnabled) {
    return { commerceEnabled, currency: lms.Currency || 'USD', plans: [], eligibility: null };
  }

  const plans = await findActivePlansByAssetType(lmsId, 'Platform');
  const { studentId: sid, context } = await resolveStudentContext(lms, studentId, studentLmsId);

  const eligibility =
    sid && plans.length
      ? await resolveAssetEligibility(lmsId, sid, { assetType: 'Platform', assetId: null, plans, context })
      : null;

  return {
    commerceEnabled,
    currency: lms.Currency || 'USD',
    plans: plans.map(serializePlan),
    eligibility
  };
};

module.exports = {
  listCatalog,
  getCourseDetail,
  getInstructorDetail,
  getBundleDetail,
  getCategoryDetail,
  getPricing,
  serializePlan
};
