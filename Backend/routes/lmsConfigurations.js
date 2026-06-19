const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  listAdminLms,
  createLmsForAdmin,
  getWebsiteConfiguration,
  updateWebsiteConfiguration,
  getCommerceSettings,
  updateCommerceSettings,
  getRegistrationSettings,
  updateRegistrationSettings
} = require('../services/lmsService');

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

router.get('/:lmsId/website', requireAuth, async (req, res, next) => {
  try {
    const data = await getWebsiteConfiguration(req.adminId, req.params.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.patch('/:lmsId/website', requireAuth, async (req, res, next) => {
  try {
    const data = await updateWebsiteConfiguration(
      req.adminId,
      req.params.lmsId,
      req.body
    );

    res.json({ success: true, message: 'Website branding updated', data });
  } catch (error) {
    next(error);
  }
});

router.get('/:lmsId/commerce-settings', requireAuth, async (req, res, next) => {
  try {
    const data = await getCommerceSettings(req.adminId, req.params.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.put('/:lmsId/commerce-settings', requireAuth, async (req, res, next) => {
  try {
    const data = await updateCommerceSettings(req.adminId, req.params.lmsId, req.body);

    res.json({ success: true, message: 'Commerce settings updated', data });
  } catch (error) {
    next(error);
  }
});

router.get('/:lmsId/registration-settings', requireAuth, async (req, res, next) => {
  try {
    const data = await getRegistrationSettings(req.adminId, req.params.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.put('/:lmsId/registration-settings', requireAuth, async (req, res, next) => {
  try {
    const data = await updateRegistrationSettings(
      req.adminId,
      req.params.lmsId,
      req.body
    );

    res.json({ success: true, message: 'Registration settings updated', data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
