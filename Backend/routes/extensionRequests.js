const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { requireStudentAuth } = require('../middleware/studentAuth');
const {
  submitExtensionRequest,
  reviewExtensionRequest,
  listExtensionRequests
} = require('../services/extensionRequestService');

// POST /api/extension-requests -> student submits an extension request (FR-16)
router.post('/', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await submitExtensionRequest(req.studentId, req.lmsId, req.body);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/extension-requests?lmsId=... -> admin lists requests for an LMS
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listExtensionRequests(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/extension-requests/:id/review -> admin approves/disapproves
router.post('/:id/review', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await reviewExtensionRequest(req.adminId, lmsId, {
      requestId: req.params.id,
      ...payload
    });

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
