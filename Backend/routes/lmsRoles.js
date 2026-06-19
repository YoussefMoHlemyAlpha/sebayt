const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  getCatalog,
  listRoles,
  createLmsRole,
  updateLmsRole,
  deleteLmsRole
} = require('../services/roleService');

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

// PUT /api/lms-roles/:id -> edit a role (applies live)
router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await updateLmsRole(req.adminId, lmsId, req.params.id, payload);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/lms-roles/:id?lmsId=... -> delete a role (blocked if assigned)
router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const lmsId = req.query.lmsId || (req.body || {}).lmsId;
    const data = await deleteLmsRole(req.adminId, lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
