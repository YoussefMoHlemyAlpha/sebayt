const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { handleUpload } = require('../utils/upload');
const {
  listMediaFiles,
  getMediaFile,
  createMediaFileForLms,
  createMediaFileFromUpload,
  updateMediaFileForLms,
  getMediaPreviewUrl,
  deleteMediaFileForLms
} = require('../services/mediaFileService');

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listMediaFiles(req.adminId, req.query.lmsId, req.query.fileType);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.post('/upload', requireAuth, handleUpload, async (req, res, next) => {
  try {
    const lmsId = req.body?.lmsId || req.query.lmsId;
    const title = req.body?.title;
    const data = await createMediaFileFromUpload(
      req.adminId,
      lmsId,
      req.file,
      title,
      req.body?.durationSeconds
    );

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await createMediaFileForLms(req.adminId, lmsId, payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/mediafiles/:id/preview-url?lmsId= — signed URL for admin preview (D44)
router.get('/:id/preview-url', requireAuth, async (req, res, next) => {
  try {
    const data = await getMediaPreviewUrl(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await getMediaFile(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await updateMediaFileForLms(req.adminId, lmsId, req.params.id, payload);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await deleteMediaFileForLms(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
