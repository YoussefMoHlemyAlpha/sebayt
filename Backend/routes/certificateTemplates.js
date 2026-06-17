const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  listCertificateTemplates,
  getCertificateTemplate,
  createCertificateTemplateForLms,
  updateCertificateTemplateForLms,
  deleteCertificateTemplateForLms
} = require('../services/certificateTemplateService');

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listCertificateTemplates(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await createCertificateTemplateForLms(req.adminId, lmsId, payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await getCertificateTemplate(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await updateCertificateTemplateForLms(req.adminId, lmsId, req.params.id, payload);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await deleteCertificateTemplateForLms(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
