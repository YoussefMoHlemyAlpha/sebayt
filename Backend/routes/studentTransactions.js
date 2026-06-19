const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { listTransactions } = require('../services/transactionService');
const { refundTransaction } = require('../services/refundService');

// GET /api/student-transactions?lmsId=...&page=...&limit=... -> transaction logs (admin, FR-32)
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listTransactions(req.adminId, req.query.lmsId, {
      page: req.query.page,
      limit: req.query.limit
    });

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/student-transactions/:id/refund -> admin-initiated refund (Decision 9)
router.post('/:id/refund', requireAuth, async (req, res, next) => {
  try {
    const data = await refundTransaction(req.adminId, req.body && req.body.lmsId, req.params.id, {
      reason: req.body && req.body.reason
    });

    res.json({ success: true, message: 'Refund issued', data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
