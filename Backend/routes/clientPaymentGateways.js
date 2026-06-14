const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { requireStudentAuth } = require('../middleware/studentAuth');
const {
  configureGateway,
  getConfiguredGateways,
  getActiveGatewaysForCheckout,
  toggleClientGateway
} = require('../services/paymentGatewayService');

// POST /api/client-payment-gateways -> configure a gateway (admin, Op 8.9.5.3)
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await configureGateway(req.adminId, lmsId, payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/client-payment-gateways?lmsId=... -> configured gateways (admin, masked credentials)
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await getConfiguredGateways(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/client-payment-gateways/active?lmsId=... -> active gateways (student, no credentials)
router.get('/active', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await getActiveGatewaysForCheckout(req.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/client-payment-gateways/:id/toggle -> toggle active status
router.patch('/:id/toggle', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, isActive } = req.body || {};
    const data = await toggleClientGateway(req.adminId, lmsId, req.params.id, isActive);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
