const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { listIssuedCertificates } = require('../services/certificateIssuanceService');

// GET /api/issued-certificates?lmsId= — admin list of issued certificates
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listIssuedCertificates(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
