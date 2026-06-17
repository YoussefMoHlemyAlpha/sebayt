const createError = require('http-errors');
const mongoose = require('mongoose');
const {
  createInstructor,
  findInstructorsByLMS,
  findInstructorById,
  updateInstructor,
  deleteInstructor
} = require('../models/instructor');
const { getMembershipContext, requirePermission } = require('./accessService');

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

const serializeInstructor = (instructor) => {
  if (!instructor) {
    return null;
  }

  return {
    id: instructor._id,
    lmsId: instructor.LMS_ID,
    name: instructor.Name,
    photo: instructor.Photo || '',
    description: instructor.Description || ''
  };
};

const buildInstructorPayload = (payload) => {
  const name = String((payload && payload.name) || '').trim();

  if (!name) {
    throw createError(400, 'Instructor name is required');
  }

  return {
    Name: name,
    Photo: payload.photo || '',
    Description: payload.description || ''
  };
};

const listInstructors = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await getMembershipContext(adminId, lmsId);
  const instructors = await findInstructorsByLMS(lmsId);

  return instructors.map(serializeInstructor);
};

const getInstructor = async (adminId, lmsId, instructorId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(instructorId, 'Instructor id');
  await getMembershipContext(adminId, lmsId);

  const instructor = await findInstructorById(lmsId, instructorId);

  if (!instructor) {
    throw createError(404, 'Instructor was not found');
  }

  return serializeInstructor(instructor);
};

const createInstructorForLms = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_instructors');

  const instructorData = buildInstructorPayload(payload);
  const instructor = await createInstructor({
    LMS_ID: lmsId,
    ...instructorData
  });

  return serializeInstructor(instructor);
};

const updateInstructorForLms = async (adminId, lmsId, instructorId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(instructorId, 'Instructor id');
  await requirePermission(adminId, lmsId, 'manage_instructors');

  const existing = await findInstructorById(lmsId, instructorId);

  if (!existing) {
    throw createError(404, 'Instructor was not found');
  }

  const instructorData = buildInstructorPayload(payload);
  const updated = await updateInstructor(lmsId, instructorId, instructorData);

  return serializeInstructor(updated);
};

const deleteInstructorForLms = async (adminId, lmsId, instructorId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(instructorId, 'Instructor id');
  await requirePermission(adminId, lmsId, 'manage_instructors');

  const deleted = await deleteInstructor(lmsId, instructorId);

  if (!deleted) {
    throw createError(404, 'Instructor was not found');
  }

  return { id: deleted._id };
};

module.exports = {
  listInstructors,
  getInstructor,
  createInstructorForLms,
  updateInstructorForLms,
  deleteInstructorForLms
};
