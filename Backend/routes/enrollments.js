const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { manualEnroll, listEnrollments } = require('../services/enrollmentService');

// POST /api/enrollments/manual -> manually enroll a student (admin, FR-19)
router.post('/manual', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await manualEnroll(req.adminId, lmsId, payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/enrollments?lmsId=... -> list all enrollments for an LMS
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listEnrollments(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
