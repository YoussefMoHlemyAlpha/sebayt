const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  listStudents,
  getStudent,
  createStudentForLms,
  updateStudentForLms,
  setStudentStatus,
  deleteStudentForLms
} = require('../services/adminStudentService');

// GET /api/students?lmsId=&search=
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listStudents(req.adminId, req.query.lmsId, {
      search: req.query.search
    });

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/students
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await createStudentForLms(req.adminId, lmsId, payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    if (error.validationErrors) {
      return res.status(error.status || 400).json({
        success: false,
        message: error.message,
        validationErrors: error.validationErrors
      });
    }
    next(error);
  }
});

// GET /api/students/:id?lmsId=
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await getStudent(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/students/:id
router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await updateStudentForLms(req.adminId, lmsId, req.params.id, payload);

    res.json({ success: true, data });
  } catch (error) {
    if (error.validationErrors) {
      return res.status(error.status || 400).json({
        success: false,
        message: error.message,
        validationErrors: error.validationErrors
      });
    }
    next(error);
  }
});

// PATCH /api/students/:id/status
router.patch('/:id/status', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, status } = req.body || {};
    const data = await setStudentStatus(req.adminId, lmsId, req.params.id, status);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/students/:id?lmsId=
router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await deleteStudentForLms(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
