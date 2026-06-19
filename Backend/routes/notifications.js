const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  listNotifications,
  unreadCount,
  markRead,
  markAllRead,
  dismiss
} = require('../services/notificationService');

// GET /api/notifications -> the admin's notifications
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listNotifications(req.adminId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/notifications/unread-count
router.get('/unread-count', requireAuth, async (req, res, next) => {
  try {
    const data = await unreadCount(req.adminId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/notifications/read-all
router.post('/read-all', requireAuth, async (req, res, next) => {
  try {
    const data = await markAllRead(req.adminId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/notifications/:id/read
router.post('/:id/read', requireAuth, async (req, res, next) => {
  try {
    const data = await markRead(req.adminId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/notifications/:id -> dismiss (remove) a notification
router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await dismiss(req.adminId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
