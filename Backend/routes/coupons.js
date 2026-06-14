const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { createCoupon, listCoupons } = require('../services/couponService');

// POST /api/coupons -> create a coupon
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await createCoupon(req.adminId, lmsId, payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/coupons?lmsId=... -> list coupons for an LMS
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listCoupons(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
