const createError = require('http-errors');
const mongoose = require('mongoose');
const {
  createBundle,
  findBundlesByLMS,
  findBundleById,
  updateBundle,
  deleteBundle
} = require('../models/bundle');
const { findCoursesByIds } = require('../models/courseModel');
const { getMembershipContext, requirePermission } = require('./accessService');

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

const serializeBundle = (bundle) => {
  if (!bundle) {
    return null;
  }

  return {
    id: bundle._id,
    lmsId: bundle.LMS_ID,
    name: bundle.Bundle_name,
    courseIds: (bundle.Courses || []).map((id) => String(id))
  };
};

// Validate the payload: a name and a set of course ids that all belong to the LMS.
const buildBundlePayload = async (lmsId, payload) => {
  const name = String((payload && payload.name) || '').trim();

  if (!name) {
    throw createError(400, 'Bundle name is required');
  }

  const courseIds = Array.isArray(payload.courseIds) ? payload.courseIds : [];
  courseIds.forEach((id) => assertValidObjectId(id, 'Course id'));

  if (courseIds.length > 0) {
    const courses = await findCoursesByIds(lmsId, courseIds);
    if (courses.length !== new Set(courseIds.map(String)).size) {
      throw createError(400, 'One or more courses do not belong to this LMS');
    }
  }

  return { Bundle_name: name, Courses: courseIds };
};

const listBundles = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await getMembershipContext(adminId, lmsId);
  const bundles = await findBundlesByLMS(lmsId);

  return bundles.map(serializeBundle);
};

const getBundle = async (adminId, lmsId, bundleId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(bundleId, 'Bundle id');
  await getMembershipContext(adminId, lmsId);

  const bundle = await findBundleById(lmsId, bundleId);

  if (!bundle) {
    throw createError(404, 'Bundle was not found');
  }

  return serializeBundle(bundle);
};

const createBundleForLms = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_courses');
  const bundleData = await buildBundlePayload(lmsId, payload);

  const bundle = await createBundle({ LMS_ID: lmsId, ...bundleData });

  return serializeBundle(bundle);
};

const updateBundleForLms = async (adminId, lmsId, bundleId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(bundleId, 'Bundle id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const existing = await findBundleById(lmsId, bundleId);
  if (!existing) {
    throw createError(404, 'Bundle was not found');
  }

  const bundleData = await buildBundlePayload(lmsId, payload);
  const updated = await updateBundle(lmsId, bundleId, bundleData);

  return serializeBundle(updated);
};

const deleteBundleForLms = async (adminId, lmsId, bundleId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(bundleId, 'Bundle id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const deleted = await deleteBundle(lmsId, bundleId);
  if (!deleted) {
    throw createError(404, 'Bundle was not found');
  }

  return { id: deleted._id };
};

module.exports = {
  listBundles,
  getBundle,
  createBundleForLms,
  updateBundleForLms,
  deleteBundleForLms
};
