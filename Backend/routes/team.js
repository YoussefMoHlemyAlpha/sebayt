const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  listTeamMembers,
  changeMemberRole,
  removeMember,
  initiateOwnershipTransfer,
  cancelOwnershipTransfer
} = require('../services/teamService');

// GET /api/team?lmsId=... -> roster of an LMS's members
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listTeamMembers(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/team/transfer -> owner initiates an ownership transfer
router.post('/transfer', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, targetAdminId } = req.body || {};
    const data = await initiateOwnershipTransfer(req.adminId, lmsId, targetAdminId);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/team/transfer?lmsId=... -> owner cancels a pending transfer
router.delete('/transfer', requireAuth, async (req, res, next) => {
  try {
    const lmsId = req.query.lmsId || (req.body || {}).lmsId;
    const data = await cancelOwnershipTransfer(req.adminId, lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/team/:memberAdminId/role -> assign/clear a member's role
router.patch('/:memberAdminId/role', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, roleId } = req.body || {};
    const data = await changeMemberRole(req.adminId, lmsId, req.params.memberAdminId, roleId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/team/:memberAdminId?lmsId=... -> remove a member
router.delete('/:memberAdminId', requireAuth, async (req, res, next) => {
  try {
    const lmsId = req.query.lmsId || (req.body || {}).lmsId;
    const data = await removeMember(req.adminId, lmsId, req.params.memberAdminId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
