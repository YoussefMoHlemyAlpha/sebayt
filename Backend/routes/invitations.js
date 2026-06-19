const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  sendInvitation,
  respondToInvitation,
  listSentInvitations,
  revokeInvitation,
  resendInvitation
} = require('../services/invitationService');

// POST /api/invitations -> invite an existing account to an LMS
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = await sendInvitation(req.adminId, req.body);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/invitations?lmsId=... -> invitations sent for an LMS
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listSentInvitations(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/invitations/:id/respond -> accept or decline
router.post('/:id/respond', requireAuth, async (req, res, next) => {
  try {
    const action = (req.body || {}).action;
    const data = await respondToInvitation(req.adminId, req.params.id, action);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/invitations/:id/resend -> reset expiry + re-notify
router.post('/:id/resend', requireAuth, async (req, res, next) => {
  try {
    const lmsId = (req.body || {}).lmsId;
    const data = await resendInvitation(req.adminId, lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/invitations/:id?lmsId=... -> revoke a pending invitation
router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const lmsId = req.query.lmsId || (req.body || {}).lmsId;
    const data = await revokeInvitation(req.adminId, lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
