const createError = require('http-errors');
const mongoose = require('mongoose');
const {
  createQuiz,
  findQuizzesByLMS,
  findQuizById,
  updateQuiz,
  deleteQuiz
} = require('../models/quizModel');
const { findQuestionsByIds } = require('../models/questionModel');
const { getMembershipContext, requirePermission } = require('./accessService');

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

const serializeQuestionRef = (question) => {
  if (!question || !question._id) {
    return null;
  }

  return {
    id: question._id,
    questionText: question.questionText,
    questionType: question.questionType,
    points: question.points
  };
};

const serializeQuiz = (quiz) => {
  if (!quiz) {
    return null;
  }

  return {
    id: quiz._id,
    lmsId: quiz.LMS_ID,
    name: quiz.name,
    createdAt: quiz.created_at,
    totalPoints: quiz.total_points ?? 0,
    timeLimit: quiz.time_limit ?? null,
    questions: (quiz.questions || []).map(serializeQuestionRef).filter(Boolean)
  };
};

const normalizeQuestionIds = (questionIds) => {
  if (!Array.isArray(questionIds)) {
    return [];
  }

  const uniqueIds = [...new Set(questionIds.map(String))];
  uniqueIds.forEach((id) => assertValidObjectId(id, 'Question id'));

  return uniqueIds;
};

const calculateTotalPoints = (questions) => {
  return questions.reduce((sum, question) => sum + (Number(question.points) || 0), 0);
};

const resolveQuizQuestions = async (lmsId, questionIds) => {
  const ids = normalizeQuestionIds(questionIds);

  if (ids.length === 0) {
    return { questionObjectIds: [], totalPoints: 0 };
  }

  const questions = await findQuestionsByIds(lmsId, ids);

  if (questions.length !== ids.length) {
    throw createError(400, 'One or more questions were not found in this LMS');
  }

  return {
    questionObjectIds: ids,
    totalPoints: calculateTotalPoints(questions)
  };
};

const buildQuizPayload = async (lmsId, payload, existing) => {
  const name = String((payload && payload.name) || '').trim();

  if (!name) {
    throw createError(400, 'Quiz name is required');
  }

  const timeLimitRaw = payload.timeLimit;
  const timeLimit =
    timeLimitRaw != null && timeLimitRaw !== ''
      ? Number(timeLimitRaw)
      : existing?.time_limit != null
        ? existing.time_limit
        : undefined;

  if (timeLimit != null && (Number.isNaN(timeLimit) || timeLimit <= 0)) {
    throw createError(400, 'Time limit must be a positive number of minutes');
  }

  const questionIds =
    payload.questionIds != null
      ? payload.questionIds
      : existing?.questions?.map((item) => String(item._id || item)) || [];

  const { questionObjectIds, totalPoints } = await resolveQuizQuestions(lmsId, questionIds);

  return {
    name,
    time_limit: timeLimit,
    questions: questionObjectIds,
    total_points: totalPoints
  };
};

const listQuizzes = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await getMembershipContext(adminId, lmsId);
  const quizzes = await findQuizzesByLMS(lmsId);

  return quizzes.map((quiz) => ({
    id: quiz._id,
    lmsId: quiz.LMS_ID,
    name: quiz.name,
    createdAt: quiz.created_at,
    totalPoints: quiz.total_points ?? 0,
    timeLimit: quiz.time_limit ?? null,
    questionCount: (quiz.questions || []).length
  }));
};

const getQuiz = async (adminId, lmsId, quizId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(quizId, 'Quiz id');
  await getMembershipContext(adminId, lmsId);

  const quiz = await findQuizById(lmsId, quizId);

  if (!quiz) {
    throw createError(404, 'Quiz was not found');
  }

  return serializeQuiz(quiz);
};

const createQuizForLms = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_courses');

  const quizData = await buildQuizPayload(lmsId, payload);
  const quiz = await createQuiz({
    LMS_ID: lmsId,
    ...quizData
  });

  const populated = await findQuizById(lmsId, quiz._id);

  return serializeQuiz(populated);
};

const updateQuizForLms = async (adminId, lmsId, quizId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(quizId, 'Quiz id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const existing = await findQuizById(lmsId, quizId);

  if (!existing) {
    throw createError(404, 'Quiz was not found');
  }

  const quizData = await buildQuizPayload(lmsId, payload, existing);
  const updated = await updateQuiz(lmsId, quizId, quizData);

  return serializeQuiz(updated);
};

const addQuestionsToQuiz = async (adminId, lmsId, quizId, questionIds) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(quizId, 'Quiz id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const existing = await findQuizById(lmsId, quizId);

  if (!existing) {
    throw createError(404, 'Quiz was not found');
  }

  const currentIds = (existing.questions || []).map((item) => String(item._id || item));
  const mergedIds = [...new Set([...currentIds, ...normalizeQuestionIds(questionIds)])];
  const { questionObjectIds, totalPoints } = await resolveQuizQuestions(lmsId, mergedIds);

  const updated = await updateQuiz(lmsId, quizId, {
    questions: questionObjectIds,
    total_points: totalPoints
  });

  return serializeQuiz(updated);
};

const removeQuestionFromQuiz = async (adminId, lmsId, quizId, questionId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(quizId, 'Quiz id');
  assertValidObjectId(questionId, 'Question id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const existing = await findQuizById(lmsId, quizId);

  if (!existing) {
    throw createError(404, 'Quiz was not found');
  }

  const remainingIds = (existing.questions || [])
    .map((item) => String(item._id || item))
    .filter((id) => id !== String(questionId));

  const { questionObjectIds, totalPoints } = await resolveQuizQuestions(lmsId, remainingIds);

  const updated = await updateQuiz(lmsId, quizId, {
    questions: questionObjectIds,
    total_points: totalPoints
  });

  return serializeQuiz(updated);
};

const deleteQuizForLms = async (adminId, lmsId, quizId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(quizId, 'Quiz id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const deleted = await deleteQuiz(lmsId, quizId);

  if (!deleted) {
    throw createError(404, 'Quiz was not found');
  }

  return { id: deleted._id };
};

module.exports = {
  listQuizzes,
  getQuiz,
  createQuizForLms,
  updateQuizForLms,
  addQuestionsToQuiz,
  removeQuestionFromQuiz,
  deleteQuizForLms
};
