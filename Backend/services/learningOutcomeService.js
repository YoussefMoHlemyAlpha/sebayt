const createError = require('http-errors');
const mongoose = require('mongoose');
const {
  createLearningOutcome,
  findLearningOutcomesByLMS,
  findLearningOutcomeById,
  updateLearningOutcome,
  deleteLearningOutcome
} = require('../models/learningOutcomeModel');
const { getMembershipContext, requirePermission } = require('./accessService');

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

const serializeLearningOutcome = (outcome) => {
  if (!outcome) {
    return null;
  }

  return {
    id: outcome._id,
    lmsId: outcome.LMS_ID,
    name: outcome.name,
    description: outcome.description || ''
  };
};

const buildLearningOutcomePayload = (payload) => {
  const name = String((payload && payload.name) || '').trim();

  if (!name) {
    throw createError(400, 'Learning outcome name is required');
  }

  return {
    name,
    description: payload.description || ''
  };
};

const listLearningOutcomes = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await getMembershipContext(adminId, lmsId);
  const outcomes = await findLearningOutcomesByLMS(lmsId);

  return outcomes.map(serializeLearningOutcome);
};

const getLearningOutcome = async (adminId, lmsId, outcomeId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(outcomeId, 'Learning outcome id');
  await getMembershipContext(adminId, lmsId);

  const outcome = await findLearningOutcomeById(lmsId, outcomeId);

  if (!outcome) {
    throw createError(404, 'Learning outcome was not found');
  }

  return serializeLearningOutcome(outcome);
};

const createLearningOutcomeForLms = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_assessments');

  const outcomeData = buildLearningOutcomePayload(payload);
  const outcome = await createLearningOutcome({
    LMS_ID: lmsId,
    ...outcomeData
  });

  return serializeLearningOutcome(outcome);
};

const updateLearningOutcomeForLms = async (adminId, lmsId, outcomeId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(outcomeId, 'Learning outcome id');
  await requirePermission(adminId, lmsId, 'manage_assessments');

  const existing = await findLearningOutcomeById(lmsId, outcomeId);

  if (!existing) {
    throw createError(404, 'Learning outcome was not found');
  }

  const outcomeData = buildLearningOutcomePayload(payload);
  const updated = await updateLearningOutcome(lmsId, outcomeId, outcomeData);

  return serializeLearningOutcome(updated);
};

const deleteLearningOutcomeForLms = async (adminId, lmsId, outcomeId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(outcomeId, 'Learning outcome id');
  await requirePermission(adminId, lmsId, 'manage_assessments');

  const deleted = await deleteLearningOutcome(lmsId, outcomeId);

  if (!deleted) {
    throw createError(404, 'Learning outcome was not found');
  }

  return { id: deleted._id };
};

module.exports = {
  listLearningOutcomes,
  getLearningOutcome,
  createLearningOutcomeForLms,
  updateLearningOutcomeForLms,
  deleteLearningOutcomeForLms
};
