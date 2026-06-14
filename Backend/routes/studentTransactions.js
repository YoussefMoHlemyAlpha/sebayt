const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { listTransactions } = require('../services/transactionService');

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

module.exports = router;
