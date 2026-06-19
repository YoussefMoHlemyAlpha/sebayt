/**
 * Admin grading surface (Decision 23 — override / manual grading).
 *
 * Lets staff with `manage_assessments` review quiz submissions and grade/override
 * essay answers. An override recomputes the section's completion via the learning
 * service's shared counting-score logic (single source of truth).
 */

const createError = require('http-errors');
const mongoose = require('mongoose');
const {
  findSubmissionById,
  findSubmissionsForLms
} = require('../models/quizSubmission');
const { findQuizById } = require('../models/quizModel');
const { findStudentById } = require('../models/student');
const { requirePermission } = require('./accessService');
const { recomputeSectionFromSubmissions, computeSubmissionScore } = require('./learningService');
const { tryNotifyStudent } = require('./notificationService');

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

const serializeSummary = (submission) => {
  const { scorePercent, hasPending } = computeSubmissionScore(submission);
  return {
    id: String(submission._id),
    quizId: String(submission.QuizID),
    studentId: String(submission.StudentId),
    courseId: submission.course_id ? String(submission.course_id) : null,
    sectionId: submission.section_id ? String(submission.section_id) : null,
    attemptNumber: submission.attempt_number || 1,
    status: submission.Status,
    submittedAt: submission['End-time'] || submission.updatedAt,
    scorePercent,
    gradingPending: hasPending
  };
};

const listSubmissions = async (adminId, lmsId, filters = {}) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }
  await requirePermission(adminId, lmsId, 'manage_assessments');

  const { quizId, courseId, pendingOnly } = filters;
  if (quizId) {
    assertValidObjectId(quizId, 'Quiz id');
  }
  if (courseId) {
    assertValidObjectId(courseId, 'Course id');
  }

  const submissions = await findSubmissionsForLms(lmsId, {
    quizId,
    courseId,
    pendingOnly: pendingOnly === true || pendingOnly === 'true'
  });
  return submissions.map(serializeSummary);
};

const getSubmission = async (adminId, lmsId, submissionId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }
  assertValidObjectId(submissionId, 'Submission id');
  await requirePermission(adminId, lmsId, 'manage_assessments');

  const submission = await findSubmissionById(submissionId);
  if (!submission || String(submission.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Quiz submission was not found');
  }

  const quiz = await findQuizById(lmsId, submission.QuizID);
  const questionsById = new Map(
    (quiz?.questions || []).map((q) => [String(q._id), q])
  );

  let studentName = '';
  try {
    const student = await findStudentById(submission.StudentId);
    studentName =
      student && String(student.LMS_ID) === String(lmsId)
        ? student.name || student.email || ''
        : '';
  } catch {
    studentName = '';
  }

  const answers = (submission.question_answers || []).map((a) => {
    const question = questionsById.get(String(a.question_id));
    return {
      questionId: String(a.question_id),
      questionText: question ? question.questionText : '(question removed)',
      questionType: question ? question.questionType : null,
      points: question ? question.points : 0,
      gradingRubric: question ? question.GradingRubric || '' : '',
      referenceAnswer:
        question && question.questionType === 'Essay' ? question.correctAnswer || '' : null,
      studentAnswer: a.answer,
      isCorrect: a.IsCorrect,
      autoScore: a.Score ?? 0,
      aiScore: a.aiScore ?? null,
      aiFeedback: a.aiFeedback || '',
      overriddenScore: a.overriddenScore ?? null,
      finalScore: a.overriddenScore ?? a.aiScore ?? a.Score ?? 0,
      gradedBy: a.gradedBy || null,
      pending: Boolean(a.pending)
    };
  });

  const { scorePercent, hasPending } = computeSubmissionScore(submission);

  return {
    ...serializeSummary(submission),
    studentName,
    quizName: quiz ? quiz.name : '',
    maxScore: submission.maxScore || 0,
    scorePercent,
    gradingPending: hasPending,
    outcomeBreakdown: submission.outcomeBreakdown || [],
    answers
  };
};

const overrideEssayGrade = async (adminId, lmsId, submissionId, questionId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }
  assertValidObjectId(submissionId, 'Submission id');
  assertValidObjectId(questionId, 'Question id');
  await requirePermission(adminId, lmsId, 'manage_assessments');

  const submission = await findSubmissionById(submissionId);
  if (!submission || String(submission.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Quiz submission was not found');
  }

  const answer = (submission.question_answers || []).find(
    (a) => String(a.question_id) === String(questionId)
  );
  if (!answer) {
    throw createError(404, 'That question is not part of this submission');
  }

  const quiz = await findQuizById(lmsId, submission.QuizID);
  const question = (quiz?.questions || []).find((q) => String(q._id) === String(questionId));
  const maxPoints = question ? question.points || 0 : 0;

  const score = Number(payload && payload.score);
  if (Number.isNaN(score) || score < 0 || score > maxPoints) {
    throw createError(400, `Score must be between 0 and ${maxPoints}`);
  }

  // A still-pending essay being graded for the first time is a "score ready"
  // nudge; re-grading an already-graded answer is an "override" (Decision 42).
  const wasPending = answer.pending === true;

  answer.overriddenScore = score;
  answer.gradedBy = 'admin';
  answer.gradedAt = new Date();
  answer.pending = false;
  if (payload && payload.reason) {
    // Append the reason to feedback for an audit trail visible to the student.
    answer.aiFeedback = `${answer.aiFeedback ? `${answer.aiFeedback}\n\n` : ''}Instructor note: ${String(
      payload.reason
    ).trim()}`;
  }
  await submission.save();

  // Re-derive section/course completion (may flip the section to completed and
  // issue a certificate). Certificates are retained on later drops (Decision 9/13).
  await recomputeSectionFromSubmissions(
    lmsId,
    submission.StudentId,
    submission.course_id,
    submission.section_id
  );

  // Notify the student their essay was graded / score changed (Decision 42).
  await tryNotifyStudent({
    recipientStudentId: submission.StudentId,
    lmsId,
    type: wasPending ? 'essay_graded' : 'score_overridden',
    title: wasPending ? 'Your essay was graded' : 'Your score was updated',
    message: wasPending
      ? 'An instructor graded your essay answer — your quiz score is now ready.'
      : 'An instructor updated the score on one of your quiz answers.',
    data: {
      submissionId: String(submission._id),
      courseId: submission.course_id ? String(submission.course_id) : null,
      link: submission.course_id ? `/learn/${submission.course_id}` : '/learn'
    }
  });

  return getSubmission(adminId, lmsId, submissionId);
};

module.exports = {
  listSubmissions,
  getSubmission,
  overrideEssayGrade
};
