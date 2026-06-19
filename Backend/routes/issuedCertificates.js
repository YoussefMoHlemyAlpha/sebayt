const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  listIssuedCertificates,
  manualIssue,
  reissueCertificate,
  revokeCertificate,
  retryCertificate
} = require('../services/certificateIssuanceService');

// GET /api/issued-certificates?lmsId= — admin list of issued certificates
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listIssuedCertificates(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/issued-certificates/issue — admin manual issue (eligibility override)
router.post('/issue', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, studentId, courseId } = req.body;
    const data = await manualIssue(req.adminId, lmsId, studentId, courseId);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/issued-certificates/:id/reissue — supersede + render anew (Decision 27)
router.post('/:id/reissue', requireAuth, async (req, res, next) => {
  try {
    const data = await reissueCertificate(req.adminId, req.body.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/issued-certificates/:id/revoke — invalidate verification (Decision 28/29)
router.post('/:id/revoke', requireAuth, async (req, res, next) => {
  try {
    const data = await revokeCertificate(
      req.adminId,
      req.body.lmsId,
      req.params.id,
      req.body.reason
    );

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/issued-certificates/:id/retry — re-render a failed issuance (Decision 29)
router.post('/:id/retry', requireAuth, async (req, res, next) => {
  try {
    const data = await retryCertificate(req.adminId, req.body.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
