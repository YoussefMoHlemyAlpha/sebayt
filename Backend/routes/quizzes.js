const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
  listQuizzes,
  getQuiz,
  createQuizForLms,
  updateQuizForLms,
  addQuestionsToQuiz,
  removeQuestionFromQuiz,
  deleteQuizForLms,
  getQuizUsage
} = require('../services/quizService');

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const data = await listQuizzes(req.adminId, req.query.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await createQuizForLms(req.adminId, lmsId, payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/quizzes/:id/usage?lmsId= — which course sections place this quiz (Decision 25)
router.get('/:id/usage', requireAuth, async (req, res, next) => {
  try {
    const data = await getQuizUsage(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await getQuiz(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, ...payload } = req.body || {};
    const data = await updateQuizForLms(req.adminId, lmsId, req.params.id, payload);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/questions', requireAuth, async (req, res, next) => {
  try {
    const { lmsId, questionIds } = req.body || {};
    const data = await addQuestionsToQuiz(req.adminId, lmsId, req.params.id, questionIds);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id/questions/:questionId', requireAuth, async (req, res, next) => {
  try {
    const data = await removeQuestionFromQuiz(
      req.adminId,
      req.query.lmsId,
      req.params.id,
      req.params.questionId
    );

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const data = await deleteQuizForLms(req.adminId, req.query.lmsId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
