const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  listCourses,
  getCourse,
  createCourseForLms,
  updateCourseForLms,
  deleteCourseForLms,
  setCourseStatus,
  getCoursePublishStatus,
  getCoursePricingCoverage,
  getCourseFormOptions
} = require('../services/courseService');

// GET /api/courses/form-options?lmsId=...
router.get('/form-options', requireAuth, async (req, res, next) => {
  try {
    const data = await getCourseFormOptions(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/courses?lmsId=...
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listCourses(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/courses
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await createCourseForLms(req.adminId, lmsId, payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/courses/:id/pricing-coverage?lmsId=... — relevant course/category/platform plans
router.get('/:id/pricing-coverage', requireAuth, async (req, res, next) => {
  try {
    const data = await getCoursePricingCoverage(
      req.adminId,
      req.query.lmsId,
      req.params.id
    );

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/courses/:id?lmsId=...
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await getCourse(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// PUT /api/courses/:id
router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await updateCourseForLms(req.adminId, lmsId, req.params.id, payload);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/courses/:id/publish-checks?lmsId=... — status + validity checks for the modal
router.get('/:id/publish-checks', requireAuth, async (req, res, next) => {
  try {
    const data = await getCoursePublishStatus(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/courses/:id/status — Draft / Published / Archived (Decision 17)
router.patch('/:id/status', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, status } = req.body || {};
    const data = await setCourseStatus(req.adminId, lmsId, req.params.id, status);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/courses/:id?lmsId=...
router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await deleteCourseForLms(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
