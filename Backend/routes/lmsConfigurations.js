const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { listAdminLms, createLmsForAdmin } = require('../services/lmsService');

// GET /api/lms-configurations -> all LMSs the admin is a member of
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listAdminLms(req.adminId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms-configurations -> create a new LMS (creator becomes owner)
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = await createLmsForAdmin(req.adminId, req.body);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
