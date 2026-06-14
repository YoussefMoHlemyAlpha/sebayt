const express = require('express');
const router = express.Router();
const { requireStudentAuth } = require('../middleware/studentAuth');
const { processCheckout } = require('../services/checkoutService');
const { getActiveGatewaysForCheckout } = require('../services/paymentGatewayService');

// POST /api/checkout -> process a cart checkout (student-facing)
router.post('/', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await processCheckout(req.studentId, req.lmsId, req.body);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/checkout/gateways?lmsId=... -> list active gateways for checkout
router.get('/gateways', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await getActiveGatewaysForCheckout(req.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
