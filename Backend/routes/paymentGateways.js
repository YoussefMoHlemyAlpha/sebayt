const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { listAvailableGateways, createSystemGateway, deleteSystemGateway, updateSystemGateway } = require('../services/paymentGatewayService');

// GET /api/payment-gateways -> list available gateway types (seed data)
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listAvailableGateways();

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/payment-gateways -> create a new system gateway
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = await createSystemGateway(req.body);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// PUT /api/payment-gateways/:id -> update a system gateway
router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await updateSystemGateway(req.params.id, req.body);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/payment-gateways/:id -> delete a system gateway
router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await deleteSystemGateway(req.params.id);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
