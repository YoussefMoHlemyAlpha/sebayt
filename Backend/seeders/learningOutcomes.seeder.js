/**
 * Seeds the platform-wide, standardized Learning Outcomes — the six cognitive
 * levels of the revised (2001) Bloom's taxonomy. These are identical for every
 * LMS and are NOT created per-tenant by admins; questions reference them when
 * tagging the cognitive level they assess (FR-12 outcome breakdown).
 *
 * Idempotent: upserts by `slug`, safe to run repeatedly. This is a prerequisite
 * seeder — outcomes must exist before questions can be tagged with one.
 */

const { upsertLearningOutcome } = require('../models/learningOutcomeModel');

// Revised Bloom's taxonomy, lowest → highest cognitive level.
const learningOutcomes = [
  {
    slug: 'remember',
    name: 'Remember',
    level: 1,
    description: 'Recall facts, terms, and basic concepts from memory.'
  },
  {
    slug: 'understand',
    name: 'Understand',
    level: 2,
    description: 'Explain ideas or concepts and interpret meaning in your own words.'
  },
  {
    slug: 'apply',
    name: 'Apply',
    level: 3,
    description: 'Use information and methods in new, concrete situations.'
  },
  {
    slug: 'analyze',
    name: 'Analyze',
    level: 4,
    description: 'Break information into parts and examine relationships and structure.'
  },
  {
    slug: 'evaluate',
    name: 'Evaluate',
    level: 5,
    description: 'Justify a decision or judge the value of ideas against criteria.'
  },
  {
    slug: 'create',
    name: 'Create',
    level: 6,
    description: 'Combine elements to produce original work or propose new solutions.'
  }
];

const seedLearningOutcomes = async () => {
  for (const outcome of learningOutcomes) {
    await upsertLearningOutcome(outcome);
    console.log(`  - upserted learning outcome: ${outcome.name}`);
  }

  return learningOutcomes.length;
};

module.exports = { seedLearningOutcomes, learningOutcomes };
