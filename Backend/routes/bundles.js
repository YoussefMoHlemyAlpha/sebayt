const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  listBundles,
  getBundle,
  createBundleForLms,
  updateBundleForLms,
  getBundlePublishStatus,
  getBundlePricingCoverage,
  setBundleStatus,
  deleteBundleForLms
} = require('../services/bundleService');

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listBundles(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await createBundleForLms(req.adminId, lmsId, payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/pricing-coverage', requireAuth, async (req, res, next) => {
  try {
    const data = await getBundlePricingCoverage(
      req.adminId,
      req.query.lmsId,
      req.params.id
    );

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/publish-checks', requireAuth, async (req, res, next) => {
  try {
    const data = await getBundlePublishStatus(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/status', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, status } = req.body || {};
    const data = await setBundleStatus(req.adminId, lmsId, req.params.id, status);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await getBundle(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await updateBundleForLms(req.adminId, lmsId, req.params.id, payload);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await deleteBundleForLms(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
