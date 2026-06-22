const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  listLearningOutcomes,
  getLearningOutcome
} = require('../services/learningOutcomeService');

/**
 * Learning outcomes are a standardized, platform-wide set (Bloom's taxonomy),
 * seeded via `seeders/learningOutcomes.seeder.js`. They are READ-ONLY here — no
 * create/update/delete; admins only reference them when tagging questions.
 */

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listLearningOutcomes();

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await getLearningOutcome(req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
