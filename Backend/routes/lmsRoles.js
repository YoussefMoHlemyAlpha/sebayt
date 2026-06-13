const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { getCatalog, listRoles, createLmsRole } = require('../services/roleService');

// GET /api/lms-roles/catalog -> available permission catalog
router.get('/catalog', requireAuth, (req, res) => {
  res.json({ success: true, data: getCatalog() });
});

// GET /api/lms-roles?lmsId=... -> roles for an LMS
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listRoles(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms-roles -> create a role for an LMS
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await createLmsRole(req.adminId, lmsId, payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
