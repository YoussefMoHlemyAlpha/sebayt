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
  getCurrencySettings,
  updateCurrencySettings,
  getRegistrationSettings,
  updateRegistrationSettings
} = require('../services/lmsService');
const {
  checkSubdomainAvailability,
  changeSubdomain,
  addCustomDomain,
  verifyCustomDomain,
  removeCustomDomain,
  listDomains
} = require('../services/domainService');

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

router.get('/:lmsId/currency-settings', requireAuth, async (req, res, next) => {
  try {
    const data = await getCurrencySettings(req.adminId, req.params.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.put('/:lmsId/currency-settings', requireAuth, async (req, res, next) => {
  try {
    const data = await updateCurrencySettings(req.adminId, req.params.lmsId, req.body);

    res.json({ success: true, message: 'Base currency updated', data });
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

// ── Domains (Feature 11 — Decisions 47–49) ──

// GET /api/lms-configurations/subdomain-available?subdomain= — wizard live check
router.get('/subdomain-available', requireAuth, async (req, res, next) => {
  try {
    const data = await checkSubdomainAvailability(req.query.subdomain);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms-configurations/:lmsId/domains — subdomain + custom domains payload
router.get('/:lmsId/domains', requireAuth, async (req, res, next) => {
  try {
    const data = await listDomains(req.adminId, req.params.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// PUT /api/lms-configurations/:lmsId/subdomain — change subdomain (grace redirect)
router.put('/:lmsId/subdomain', requireAuth, async (req, res, next) => {
  try {
    const data = await changeSubdomain(req.adminId, req.params.lmsId, req.body?.subdomain);

    res.json({ success: true, message: 'Subdomain updated', data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms-configurations/:lmsId/custom-domains — add a custom domain
router.post('/:lmsId/custom-domains', requireAuth, async (req, res, next) => {
  try {
    const data = await addCustomDomain(req.adminId, req.params.lmsId, req.body?.domain);

    res.status(201).json({ success: true, message: 'Custom domain added — verify ownership to activate', data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms-configurations/:lmsId/custom-domains/verify — run DNS verification
router.post('/:lmsId/custom-domains/verify', requireAuth, async (req, res, next) => {
  try {
    const data = await verifyCustomDomain(req.adminId, req.params.lmsId, req.body?.domain);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/lms-configurations/:lmsId/custom-domains — remove a custom domain
router.delete('/:lmsId/custom-domains', requireAuth, async (req, res, next) => {
  try {
    const domain = req.body?.domain || req.query.domain;
    const data = await removeCustomDomain(req.adminId, req.params.lmsId, domain);

    res.json({ success: true, message: 'Custom domain removed', data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
