const mongoose = require('mongoose');
const Schema = mongoose.Schema;

/**
 * Learning outcomes are STANDARDIZED across the whole platform — they are the six
 * cognitive levels of (revised) Bloom's taxonomy, identical for every LMS. They
 * are NOT created per-tenant by admins; they are seeded once
 * (`seeders/learningOutcomes.seeder.js`) and only referenced (read-only) when
 * authoring questions.
 *
 * This re-aligns with `db_design` Listing 16 (Learning Outcome), which scopes the
 * outcome by `{ name, description }` only — never by LMS_ID. `slug` (idempotent
 * seeding key) and `level` (Bloom ordering) are deliberate extensions.
 */
const learningOutcomeSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    level: { type: Number, required: true } // Bloom level 1 (Remember) … 6 (Create)
  },
  { timestamps: true }
);

const LearningOutcome = mongoose.model('LearningOutcome', learningOutcomeSchema, 'learning_outcomes');

const findAllLearningOutcomes = async () => {
  return LearningOutcome.find({}).sort({ level: 1, name: 1 });
};

const findLearningOutcomeById = async (outcomeId) => {
  return LearningOutcome.findById(outcomeId);
};

// Idempotent upsert by slug — used by the standardized Bloom's taxonomy seeder.
const upsertLearningOutcome = async (data) => {
  return LearningOutcome.findOneAndUpdate(
    { slug: data.slug },
    { $set: data },
    { upsert: true, new: true }
  );
};

module.exports = {
  LearningOutcome,
  findAllLearningOutcomes,
  findLearningOutcomeById,
  upsertLearningOutcome
};
