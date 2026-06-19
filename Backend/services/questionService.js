const createError = require('http-errors');
const mongoose = require('mongoose');
const {
  QUESTION_TYPES,
  createQuestion,
  findQuestionsByLMS,
  findQuestionById,
  updateQuestion,
  deleteQuestion
} = require('../models/questionModel');
const { findLearningOutcomeById } = require('../models/learningOutcomeModel');
const { getMembershipContext, requirePermission } = require('./accessService');

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

const serializeLearningOutcomeRef = (outcome) => {
  if (!outcome) {
    return null;
  }

  if (typeof outcome === 'object' && outcome._id) {
    return {
      id: outcome._id,
      name: outcome.name
    };
  }

  return { id: outcome };
};

const serializeQuestion = (question) => {
  if (!question) {
    return null;
  }

  return {
    id: question._id,
    lmsId: question.LMS_ID,
    questionText: question.questionText,
    questionImage: question.QuestionImage || '',
    questionType: question.questionType,
    points: question.points,
    learningOutcomeId: question.LearningOutcomeId
      ? question.LearningOutcomeId._id || question.LearningOutcomeId
      : null,
    learningOutcome: serializeLearningOutcomeRef(question.LearningOutcomeId),
    options: question.Options || [],
    correctAnswer: question.correctAnswer,
    gradingRubric: question.GradingRubric || ''
  };
};

const validateQuestionPayload = async (lmsId, payload, existing) => {
  const questionText = String((payload && payload.questionText) || '').trim();

  if (!questionText) {
    throw createError(400, 'Question text is required');
  }

  const questionType = payload.questionType || existing?.questionType;

  if (!QUESTION_TYPES.includes(questionType)) {
    throw createError(400, 'Question type must be MCQ or Essay');
  }

  const points = payload.points != null ? Number(payload.points) : existing?.points;

  if (points == null || Number.isNaN(points) || points <= 0) {
    throw createError(400, 'Points must be a positive number');
  }

  if (payload.learningOutcomeId) {
    assertValidObjectId(payload.learningOutcomeId, 'Learning outcome id');
    const outcome = await findLearningOutcomeById(lmsId, payload.learningOutcomeId);

    if (!outcome) {
      throw createError(400, 'Learning outcome was not found in this LMS');
    }
  }

  const options = payload.options ?? existing?.Options ?? [];

  if (questionType === 'MCQ') {
    const mcqOptions = Array.isArray(options) ? options.map((item) => String(item).trim()).filter(Boolean) : [];

    if (mcqOptions.length < 2) {
      throw createError(400, 'MCQ questions require at least two options');
    }

    const correctAnswer =
      payload.correctAnswer != null ? Number(payload.correctAnswer) : existing?.correctAnswer;

    if (
      correctAnswer == null ||
      Number.isNaN(correctAnswer) ||
      correctAnswer < 0 ||
      correctAnswer >= mcqOptions.length
    ) {
      throw createError(400, 'MCQ correct answer must be a valid option index');
    }
  }

  if (questionType === 'Essay') {
    const gradingRubric = String(
      (payload.gradingRubric ?? existing?.GradingRubric ?? '').trim()
    );

    if (!gradingRubric) {
      throw createError(400, 'Essay questions require a grading rubric');
    }
  }
};

const buildQuestionPayload = async (lmsId, payload, existing) => {
  await validateQuestionPayload(lmsId, payload, existing);

  const questionType = payload.questionType || existing.questionType;
  const options =
    questionType === 'MCQ'
      ? (payload.options ?? existing?.Options ?? []).map((item) => String(item).trim()).filter(Boolean)
      : [];

  const data = {
    questionText: String(payload.questionText || existing.questionText).trim(),
    QuestionImage: payload.questionImage ?? existing?.QuestionImage ?? '',
    questionType,
    points: Number(payload.points != null ? payload.points : existing.points),
    LearningOutcomeId: payload.learningOutcomeId || existing?.LearningOutcomeId || undefined,
    Options: options
  };

  if (questionType === 'MCQ') {
    data.correctAnswer = Number(
      payload.correctAnswer != null ? payload.correctAnswer : existing.correctAnswer
    );
    data.GradingRubric = undefined;
  } else {
    data.correctAnswer = payload.correctAnswer ?? existing?.correctAnswer ?? '';
    data.GradingRubric = String(
      (payload.gradingRubric ?? existing?.GradingRubric ?? '').trim()
    );
  }

  return data;
};

const listQuestions = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await getMembershipContext(adminId, lmsId);
  const questions = await findQuestionsByLMS(lmsId);

  return questions.map(serializeQuestion);
};

const getQuestion = async (adminId, lmsId, questionId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(questionId, 'Question id');
  await getMembershipContext(adminId, lmsId);

  const question = await findQuestionById(lmsId, questionId);

  if (!question) {
    throw createError(404, 'Question was not found');
  }

  return serializeQuestion(question);
};

const createQuestionForLms = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_assessments');

  const questionData = await buildQuestionPayload(lmsId, payload);
  const question = await createQuestion({
    LMS_ID: lmsId,
    ...questionData
  });

  const populated = await findQuestionById(lmsId, question._id);

  return serializeQuestion(populated);
};

const updateQuestionForLms = async (adminId, lmsId, questionId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(questionId, 'Question id');
  await requirePermission(adminId, lmsId, 'manage_assessments');

  const existing = await findQuestionById(lmsId, questionId);

  if (!existing) {
    throw createError(404, 'Question was not found');
  }

  const questionData = await buildQuestionPayload(lmsId, payload, existing);
  const updated = await updateQuestion(lmsId, questionId, questionData);

  return serializeQuestion(updated);
};

const deleteQuestionForLms = async (adminId, lmsId, questionId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(questionId, 'Question id');
  await requirePermission(adminId, lmsId, 'manage_assessments');

  const deleted = await deleteQuestion(lmsId, questionId);

  if (!deleted) {
    throw createError(404, 'Question was not found');
  }

  return { id: deleted._id };
};

module.exports = {
  listQuestions,
  getQuestion,
  createQuestionForLms,
  updateQuestionForLms,
  deleteQuestionForLms
};
