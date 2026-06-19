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
const {
  findCourseById,
  findCoursesByLMS,
  findCoursesByIds
} = require('../models/courseModel');
const { findProgress } = require('../models/courseProgress');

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

/**
 * Resolve the access STATE of every course the student has ever held access to
 * — active OR expired (Decision 13). Returns a Map keyed by courseId:
 *   { state: 'active' | 'expired', via, expiresAt }
 *
 * An active grant always wins over an expired one for the same course; among
 * expired-only grants the latest expiry is kept. Courses the student never held
 * are absent from the map.
 */
const resolveCourseAccessStates = async (lmsId, studentId) => {
  const enrollments = await findEnrollmentsByStudent(lmsId, studentId);
  if (enrollments.length === 0) {
    return new Map();
  }

  const allCourses = await findCoursesByLMS(lmsId);
  const courseById = new Map(allCourses.map((c) => [String(c._id), c]));

  // Pre-resolve bundle → course memberships for any bundle enrollment.
  const bundleIds = enrollments
    .filter((e) => e.asset_type === 'Bundle' && e.asset_id)
    .map((e) => e.asset_id);
  const bundleMap = new Map();
  if (bundleIds.length > 0) {
    const bundles = await findBundlesByIds(lmsId, bundleIds);
    bundles.forEach((b) => bundleMap.set(String(b._id), (b.Courses || []).map(String)));
  }

  // Which courses does a single enrollment grant?
  const grantedCourseIds = (enrollment) => {
    if (enrollment.asset_type === 'Platform') {
      return allCourses.map((c) => String(c._id));
    }
    if (enrollment.asset_type === 'Course' && enrollment.asset_id) {
      return [String(enrollment.asset_id)];
    }
    if (enrollment.asset_type === 'Bundle' && enrollment.asset_id) {
      return bundleMap.get(String(enrollment.asset_id)) || [];
    }
    if (enrollment.asset_type === 'Category' && enrollment.asset_id) {
      const cat = String(enrollment.asset_id);
      return allCourses
        .filter((c) => c.Category_ID && String(c.Category_ID._id || c.Category_ID) === cat)
        .map((c) => String(c._id));
    }
    return [];
  };

  const entryFor = (enrollment, active) => ({
    state: active ? 'active' : 'expired',
    via: enrollment.asset_type,
    expiresAt: enrollment.Expires_At || null,
    enrollmentId: String(enrollment._id),
    assetId: enrollment.asset_id ? String(enrollment.asset_id) : null
  });

  const states = new Map();
  for (const enrollment of enrollments) {
    const active = isActive(enrollment);
    const expiresAt = enrollment.Expires_At || null;
    for (const courseId of grantedCourseIds(enrollment)) {
      if (!courseById.has(courseId)) {
        continue;
      }
      const current = states.get(courseId);
      if (!current) {
        states.set(courseId, entryFor(enrollment, active));
        continue;
      }
      if (active && current.state !== 'active') {
        // Active always supersedes an expired grant.
        states.set(courseId, entryFor(enrollment, true));
      } else if (!active && current.state === 'expired') {
        // Keep the latest expiry among expired-only grants.
        const newer = expiresAt && current.expiresAt && new Date(expiresAt) > new Date(current.expiresAt);
        if (newer || !current.expiresAt) {
          states.set(courseId, entryFor(enrollment, false));
        }
      }
    }
  }

  return states;
};

/**
 * Decision 20 — prerequisite gate at course START (not purchase). A course is
 * locked until every prerequisite course is completed (courseProgress.completed).
 * Edge cases:
 *   - a prerequisite course that no longer exists is treated as satisfied
 *     (avoids a permanent deadlock when a prereq is deleted);
 *   - "completed" = courseProgress.completed === true (100%, consistent with
 *     certificate issuance).
 * Returns { locked, lockedBy: [{ courseId, title }] }.
 */
const resolveCoursePrerequisites = async (lmsId, studentId, course) => {
  const prereqIds = (course.Prerequisites || []).map(String);
  if (prereqIds.length === 0) {
    return { locked: false, lockedBy: [] };
  }

  // Only consider prerequisites that still exist (deleted ones are satisfied).
  const existing = await findCoursesByIds(lmsId, prereqIds);
  const lockedBy = [];

  for (const prereq of existing) {
    const progress = await findProgress(lmsId, studentId, prereq._id);
    if (!progress || progress.completed !== true) {
      lockedBy.push({ courseId: String(prereq._id), title: prereq.Title });
    }
  }

  return { locked: lockedBy.length > 0, lockedBy };
};

module.exports = {
  isActive,
  loadActiveEnrollments,
  canAccessCourse,
  listAccessibleCourses,
  resolveCourseAccessStates,
  resolveCoursePrerequisites
};
