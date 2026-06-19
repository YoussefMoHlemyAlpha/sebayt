/**
 * Student course-access resolution.
 *
 * Implements the access contract documented in checkoutService.js: a student
 * can access a course if they hold an *active* enrollment (Expires_At null or in
 * the future) whose asset grants that course:
 *   - Course   → asset_id === courseId
 *   - Bundle   → bundle.Courses includes courseId
 *   - Category → course.Category_ID === asset_id
 *   - Platform → any course in the LMS
 */

const { findEnrollmentsByStudent } = require('../models/enrollment');
const { findBundlesByIds } = require('../models/bundle');
const { findCourseById, findCoursesByLMS } = require('../models/courseModel');

const isActive = (enrollment) => {
  const expires = enrollment.Expires_At;
  return !expires || new Date(expires).getTime() > Date.now();
};

// Collect the active enrollments for a student, split by asset type.
const loadActiveEnrollments = async (lmsId, studentId) => {
  const enrollments = await findEnrollmentsByStudent(lmsId, studentId);
  return enrollments.filter(isActive);
};

/**
 * Does the student have active access to a specific course?
 * Returns { allowed: boolean, via: 'Course'|'Bundle'|'Category'|'Platform'|null }.
 */
const canAccessCourse = async (lmsId, studentId, courseId) => {
  const active = await loadActiveEnrollments(lmsId, studentId);

  if (active.length === 0) {
    return { allowed: false, via: null };
  }

  // Platform grant short-circuits everything.
  if (active.some((e) => e.asset_type === 'Platform')) {
    return { allowed: true, via: 'Platform' };
  }

  const courseIdStr = String(courseId);

  // Direct course grants.
  if (active.some((e) => e.asset_type === 'Course' && String(e.asset_id) === courseIdStr)) {
    return { allowed: true, via: 'Course' };
  }

  // Bundle grants — does any enrolled bundle contain this course?
  const bundleIds = active
    .filter((e) => e.asset_type === 'Bundle' && e.asset_id)
    .map((e) => e.asset_id);
  if (bundleIds.length > 0) {
    const bundles = await findBundlesByIds(lmsId, bundleIds);
    const inBundle = bundles.some((bundle) =>
      (bundle.Courses || []).some((id) => String(id) === courseIdStr)
    );
    if (inBundle) {
      return { allowed: true, via: 'Bundle' };
    }
  }

  // Category grants — does the course's category match an enrolled category?
  const categoryIds = active
    .filter((e) => e.asset_type === 'Category' && e.asset_id)
    .map((e) => String(e.asset_id));
  if (categoryIds.length > 0) {
    const course = await findCourseById(lmsId, courseId);
    const courseCategory = course && course.Category_ID
      ? String(course.Category_ID._id || course.Category_ID)
      : null;
    if (courseCategory && categoryIds.includes(courseCategory)) {
      return { allowed: true, via: 'Category' };
    }
  }

  return { allowed: false, via: null };
};

/**
 * All courses the student can currently access (for "My courses").
 * Returns an array of course documents.
 */
const listAccessibleCourses = async (lmsId, studentId) => {
  const active = await loadActiveEnrollments(lmsId, studentId);

  if (active.length === 0) {
    return [];
  }

  const allCourses = await findCoursesByLMS(lmsId);

  // Platform → everything.
  if (active.some((e) => e.asset_type === 'Platform')) {
    return allCourses;
  }

  const grantedCourseIds = new Set();
  const grantedCategoryIds = new Set();

  active.forEach((e) => {
    if (e.asset_type === 'Course' && e.asset_id) {
      grantedCourseIds.add(String(e.asset_id));
    }
    if (e.asset_type === 'Category' && e.asset_id) {
      grantedCategoryIds.add(String(e.asset_id));
    }
  });

  const bundleIds = active
    .filter((e) => e.asset_type === 'Bundle' && e.asset_id)
    .map((e) => e.asset_id);
  if (bundleIds.length > 0) {
    const bundles = await findBundlesByIds(lmsId, bundleIds);
    bundles.forEach((bundle) => {
      (bundle.Courses || []).forEach((id) => grantedCourseIds.add(String(id)));
    });
  }

  return allCourses.filter((course) => {
    const idMatch = grantedCourseIds.has(String(course._id));
    const categoryId = course.Category_ID
      ? String(course.Category_ID._id || course.Category_ID)
      : null;
    const categoryMatch = categoryId && grantedCategoryIds.has(categoryId);
    return idMatch || categoryMatch;
  });
};

module.exports = {
  isActive,
  loadActiveEnrollments,
  canAccessCourse,
  listAccessibleCourses
};
