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
const { findCoursesByLMS } = require('../models/courseModel');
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
    passPercentage: quiz.pass_percentage ?? null,
    maxAttempts: quiz.max_attempts ?? null,
    scoringMode: quiz.scoring_mode || 'best',
    cooldownMinutes: quiz.cooldown_minutes ?? 0,
    standaloneEnabled: Boolean(quiz.standalone_enabled),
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

  // Guardrail — a quiz with no questions can't be taken or scored.
  if (questionObjectIds.length === 0) {
    throw createError(400, 'A quiz needs at least one question');
  }

  // Decision 24 — pass mark: null means "unset" (the learning service applies the
  // platform default). An explicit 0–100 is honoured.
  let passPercentage;
  if (payload.passPercentage !== undefined) {
    if (payload.passPercentage === null || payload.passPercentage === '') {
      passPercentage = null;
    } else {
      passPercentage = Number(payload.passPercentage);
      if (Number.isNaN(passPercentage) || passPercentage < 0 || passPercentage > 100) {
        throw createError(400, 'Pass percentage must be between 0 and 100');
      }
    }
  } else {
    passPercentage = existing ? existing.pass_percentage ?? null : null;
  }

  // Decision 22 — max attempts: null = unlimited, otherwise an integer ≥ 1.
  let maxAttempts;
  if (payload.maxAttempts !== undefined) {
    if (payload.maxAttempts === null || payload.maxAttempts === '') {
      maxAttempts = null;
    } else {
      maxAttempts = Number(payload.maxAttempts);
      if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
        throw createError(400, 'Max attempts must be a whole number of 1 or more (or unlimited)');
      }
    }
  } else {
    maxAttempts = existing ? existing.max_attempts ?? null : 1;
  }

  const scoringModeRaw =
    payload.scoringMode !== undefined ? payload.scoringMode : existing?.scoring_mode;
  const scoringMode = scoringModeRaw === 'last' ? 'last' : 'best';

  const standaloneEnabled =
    payload.standaloneEnabled !== undefined
      ? Boolean(payload.standaloneEnabled)
      : existing
        ? Boolean(existing.standalone_enabled)
        : false;

  let cooldownMinutes;
  if (payload.cooldownMinutes !== undefined && payload.cooldownMinutes !== '') {
    cooldownMinutes = Number(payload.cooldownMinutes);
    if (Number.isNaN(cooldownMinutes) || cooldownMinutes < 0) {
      throw createError(400, 'Cooldown minutes must be 0 or more');
    }
  } else {
    cooldownMinutes = existing ? existing.cooldown_minutes ?? 0 : 0;
  }

  return {
    name,
    time_limit: timeLimit,
    pass_percentage: passPercentage,
    max_attempts: maxAttempts,
    scoring_mode: scoringMode,
    cooldown_minutes: cooldownMinutes,
    standalone_enabled: standaloneEnabled,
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

  // Decision 25 — count course-section placements per quiz in a single pass so the
  // admin list can proactively disable deletion of in-use quizzes.
  const courses = await findCoursesByLMS(lmsId);
  const usageByQuiz = new Map();
  courses.forEach((course) => {
    (course.Sections || []).forEach((section) => {
      if (section.Section_Type === 'Quiz' && section.Resource_ID) {
        const key = String(section.Resource_ID);
        usageByQuiz.set(key, (usageByQuiz.get(key) || 0) + 1);
      }
    });
  });

  return quizzes.map((quiz) => ({
    id: quiz._id,
    lmsId: quiz.LMS_ID,
    name: quiz.name,
    createdAt: quiz.created_at,
    totalPoints: quiz.total_points ?? 0,
    timeLimit: quiz.time_limit ?? null,
    questionCount: (quiz.questions || []).length,
    standaloneEnabled: Boolean(quiz.standalone_enabled),
    usageCount: usageByQuiz.get(String(quiz._id)) || 0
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

  await requirePermission(adminId, lmsId, 'manage_assessments');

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
  await requirePermission(adminId, lmsId, 'manage_assessments');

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
  await requirePermission(adminId, lmsId, 'manage_assessments');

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
  await requirePermission(adminId, lmsId, 'manage_assessments');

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

// Decision 25 — where is this quiz placed? Scan every course's sections for a
// Quiz section whose Resource_ID is this quiz. Used for the editor's reuse
// warning and the delete guard.
const resolveQuizUsage = async (lmsId, quizId) => {
  const courses = await findCoursesByLMS(lmsId);
  const usage = [];
  courses.forEach((course) => {
    (course.Sections || []).forEach((section) => {
      if (
        section.Section_Type === 'Quiz' &&
        section.Resource_ID &&
        String(section.Resource_ID) === String(quizId)
      ) {
        usage.push({
          courseId: String(course._id),
          courseTitle: course.Title,
          sectionId: String(section._id),
          sectionTitle: section.Section_Title
        });
      }
    });
  });
  return usage;
};

const getQuizUsage = async (adminId, lmsId, quizId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }
  assertValidObjectId(quizId, 'Quiz id');
  await getMembershipContext(adminId, lmsId);

  return resolveQuizUsage(lmsId, quizId);
};

const deleteQuizForLms = async (adminId, lmsId, quizId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(quizId, 'Quiz id');
  await requirePermission(adminId, lmsId, 'manage_assessments');

  // Decision 25 — block deletion of a quiz still placed in a course section.
  const usage = await resolveQuizUsage(lmsId, quizId);
  if (usage.length > 0) {
    throw createError(
      409,
      `This quiz is used by ${usage.length} course section(s) — remove it from those sections before deleting`
    );
  }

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
  deleteQuizForLms,
  getQuizUsage
};
