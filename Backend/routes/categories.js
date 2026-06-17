const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  listCategories,
  getCategory,
  createCategoryForLms,
  updateCategoryForLms,
  deleteCategoryForLms
} = require('../services/categoryService');

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listCategories(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await createCategoryForLms(req.adminId, lmsId, payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await getCategory(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await updateCategoryForLms(req.adminId, lmsId, req.params.id, payload);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await deleteCategoryForLms(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
