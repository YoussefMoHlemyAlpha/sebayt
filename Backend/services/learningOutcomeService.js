const createError = require('http-errors');
const mongoose = require('mongoose');
const {
  findAllLearningOutcomes,
  findLearningOutcomeById
} = require('../models/learningOutcomeModel');

/**
 * Learning outcomes are a platform-wide standardized set (Bloom's taxonomy),
 * seeded once and shared by every LMS. Admins can only READ them (to tag
 * questions) — they are never created/edited/deleted per-tenant.
 */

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
    slug: outcome.slug,
    name: outcome.name,
    description: outcome.description || '',
    level: outcome.level
  };
};

const listLearningOutcomes = async () => {
  const outcomes = await findAllLearningOutcomes();
  return outcomes.map(serializeLearningOutcome);
};

const getLearningOutcome = async (outcomeId) => {
  assertValidObjectId(outcomeId, 'Learning outcome id');

  const outcome = await findLearningOutcomeById(outcomeId);

  if (!outcome) {
    throw createError(404, 'Learning outcome was not found');
  }

  return serializeLearningOutcome(outcome);
};

module.exports = {
  listLearningOutcomes,
  getLearningOutcome,
  serializeLearningOutcome
};
