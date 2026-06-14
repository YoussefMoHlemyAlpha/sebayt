const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  createMonetizationPlan,
  listMonetizationPlans,
  getMonetizationPlan
} = require('../services/commerceService');

// POST /api/monetization-plans -> create a monetization plan
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await createMonetizationPlan(req.adminId, lmsId, payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/monetization-plans?lmsId=... -> list plans for an LMS
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listMonetizationPlans(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/monetization-plans/:id?lmsId=... -> get a single plan
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await getMonetizationPlan(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
