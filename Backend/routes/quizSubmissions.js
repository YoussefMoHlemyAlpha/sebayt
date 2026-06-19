const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  listSubmissions,
  getSubmission,
  overrideEssayGrade
} = require('../services/quizSubmissionService');

// GET /api/quiz-submissions?lmsId=&quizId=&courseId=&pending=true
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listSubmissions(req.adminId, req.query.lmsId, {
      quizId: req.query.quizId,
      courseId: req.query.courseId,
      pendingOnly: req.query.pending
    });

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/quiz-submissions/:id?lmsId=
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await getSubmission(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/quiz-submissions/:id/answers/:questionId/grade — override an essay score
router.patch('/:id/answers/:questionId/grade', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, score, reason } = req.body || {};
    const data = await overrideEssayGrade(req.adminId, lmsId, req.params.id, req.params.questionId, {
      score,
      reason
    });

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
