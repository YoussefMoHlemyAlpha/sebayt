/**
 * Student-facing learning service: the course player, section progress, quiz
 * taking/grading, and "my courses" / "my certificates".
 *
 * All functions are scoped to (lmsId, studentId) coming from the student JWT
 * (req.studentId / req.lmsId). Content is always access-gated via
 * courseAccessService.canAccessCourse.
 */

const createError = require('http-errors');
const mongoose = require('mongoose');
const { findCourseById } = require('../models/courseModel');
const { findMediaFileById } = require('../models/mediaFileModel');
const { findQuizById } = require('../models/quizModel');
const {
  getOrCreateProgress,
  findProgress,
  saveProgress
} = require('../models/courseProgress');
const {
  createSubmission,
  findSubmissionById
} = require('../models/quizSubmission');
const { canAccessCourse, listAccessibleCourses } = require('./courseAccessService');

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

// ── Progress helpers ──

// Build a quick index of section progress by section_index.
const indexSections = (progress) => {
  const map = new Map();
  (progress.sections || []).forEach((section) => {
    map.set(section.section_index, section);
  });
  return map;
};

// FR-07: a section is unlocked when every prerequisite section has reached its
// required Percentage_Of_Completion (Content prereqs require completion).
const isSectionLocked = (section, progressMap) => {
  const prereqs = section.Section_Prerequisites || [];
  return prereqs.some((prereq) => {
    const done = progressMap.get(prereq.section_id);
    const requiredPercent = prereq.Precentage_Of_Completion || 0;
    if (!done) {
      return true;
    }
    if (requiredPercent > 0) {
      return (done.percent || 0) < requiredPercent;
    }
    return done.status !== 'completed';
  });
};

// Recompute overall course completion; returns true if the course just became
// (or already is) fully complete.
const recomputeCompletion = (progress, totalSections) => {
  const completedCount = (progress.sections || []).filter(
    (section) => section.status === 'completed'
  ).length;
  progress.percent_complete = totalSections === 0
    ? 0
    : Math.round((completedCount / totalSections) * 100);

  const nowComplete = totalSections > 0 && completedCount >= totalSections;
  if (nowComplete && !progress.completed) {
    progress.completed = true;
    progress.completed_at = new Date();
  }
  return progress.completed;
};

// Fetch (read-only) the student's section progress map for a course.
const loadProgressMap = async (lmsId, studentId, courseId) => {
  const progress = await findProgress(lmsId, studentId, courseId);
  return progress ? indexSections(progress) : new Map();
};

// ── Resource resolution ──

const resolveSectionResource = async (lmsId, section) => {
  if (!section.Resource_ID) {
    return null;
  }

  if (section.Section_Type === 'Quiz') {
    const quiz = await findQuizById(lmsId, section.Resource_ID);
    if (!quiz) {
      return null;
    }
    return {
      kind: 'Quiz',
      quizId: String(quiz._id),
      name: quiz.name,
      questionCount: (quiz.questions || []).length,
      passPercentage: quiz.pass_percentage || 0,
      timeLimit: quiz.time_limit || null
    };
  }

  // Video / Content → media file
  const media = await findMediaFileById(lmsId, section.Resource_ID);
  if (!media) {
    return null;
  }
  return {
    kind: section.Section_Type,
    title: media.Title,
    url: media.File_URL,
    fileType: media.File_Type
  };
};

// ── Public API ──

const listMyCourses = async (lmsId, studentId) => {
  const courses = await listAccessibleCourses(lmsId, studentId);
  const progressDocs = await Promise.all(
    courses.map((course) => findProgress(lmsId, studentId, course._id))
  );

  return courses.map((course, i) => {
    const progress = progressDocs[i];
    return {
      id: String(course._id),
      title: course.Title,
      thumbnail: course.Thumbnail || '',
      description: course.Description || '',
      sectionCount: (course.Sections || []).length,
      percentComplete: progress ? progress.percent_complete : 0,
      completed: progress ? progress.completed : false
    };
  });
};

const getCourseForLearning = async (lmsId, studentId, courseId) => {
  assertValidObjectId(courseId, 'Course id');

  const { allowed } = await canAccessCourse(lmsId, studentId, courseId);
  if (!allowed) {
    throw createError(403, 'You do not have access to this course');
  }

  const course = await findCourseById(lmsId, courseId);
  if (!course) {
    throw createError(404, 'Course was not found');
  }

  const progressMap = await loadProgressMap(lmsId, studentId, courseId);
  const sections = await Promise.all(
    (course.Sections || []).map(async (section, index) => {
      const sectionProgress = progressMap.get(index);
      const resource = await resolveSectionResource(lmsId, section);
      return {
        index,
        title: section.Section_Title,
        type: section.Section_Type,
        resource,
        locked: isSectionLocked(section, progressMap),
        status: sectionProgress ? sectionProgress.status : 'not_started',
        percent: sectionProgress ? sectionProgress.percent : 0,
        score: sectionProgress ? sectionProgress.score : undefined
      };
    })
  );

  const completedCount = sections.filter((s) => s.status === 'completed').length;

  return {
    id: String(course._id),
    title: course.Title,
    description: course.Description || '',
    thumbnail: course.Thumbnail || '',
    instructor: course.Instructor_ID ? course.Instructor_ID.Name || '' : '',
    hasCertificate: Boolean(course.Certificate_Template_ID),
    sections,
    percentComplete: sections.length === 0 ? 0 : Math.round((completedCount / sections.length) * 100),
    completed: sections.length > 0 && completedCount >= sections.length
  };
};

// Record progress for a Video or Content section. Quiz sections complete via
// the quiz submit flow, not here.
const updateSectionProgress = async (lmsId, studentId, courseId, sectionIndex, payload) => {
  assertValidObjectId(courseId, 'Course id');

  const { allowed } = await canAccessCourse(lmsId, studentId, courseId);
  if (!allowed) {
    throw createError(403, 'You do not have access to this course');
  }

  const course = await findCourseById(lmsId, courseId);
  if (!course) {
    throw createError(404, 'Course was not found');
  }

  const index = Number(sectionIndex);
  const section = (course.Sections || [])[index];
  if (!section) {
    throw createError(404, 'Section was not found');
  }
  if (section.Section_Type === 'Quiz') {
    throw createError(400, 'Quiz sections are completed by submitting the quiz');
  }

  const progress = await getOrCreateProgress(lmsId, studentId, courseId);
  const progressMap = indexSections(progress);

  if (isSectionLocked(section, progressMap)) {
    throw createError(403, 'This section is locked — complete its prerequisites first');
  }

  // Video carries a watch percentage; Content (PDF/PPT) is simply marked done.
  let percent = 100;
  if (section.Section_Type === 'Video' && payload && payload.percent !== undefined) {
    percent = Math.max(0, Math.min(100, Number(payload.percent) || 0));
  }
  const status = percent >= 100 ? 'completed' : 'in_progress';

  const existing = progressMap.get(index);
  if (existing) {
    existing.percent = Math.max(existing.percent || 0, percent);
    existing.status = existing.percent >= 100 ? 'completed' : status;
    existing.section_type = section.Section_Type;
    if (existing.status === 'completed' && !existing.completed_at) {
      existing.completed_at = new Date();
    }
  } else {
    progress.sections.push({
      section_index: index,
      section_type: section.Section_Type,
      status,
      percent,
      completed_at: status === 'completed' ? new Date() : undefined
    });
  }

  const justCompleted = recomputeCompletion(progress, (course.Sections || []).length);
  await saveProgress(progress);

  if (justCompleted) {
    // Lazy require avoids any load-order coupling with the issuance service.
    const { issueIfEligible } = require('./certificateIssuanceService');
    await issueIfEligible(lmsId, studentId, courseId).catch(() => {});
  }

  return {
    sectionIndex: index,
    percent,
    status: progressMap.get(index) ? progressMap.get(index).status : status,
    percentComplete: progress.percent_complete,
    completed: progress.completed
  };
};

module.exports = {
  // shared helpers reused by quiz-taking (Phase 4)
  assertValidObjectId,
  indexSections,
  isSectionLocked,
  recomputeCompletion,
  resolveSectionResource,
  // public
  listMyCourses,
  getCourseForLearning,
  updateSectionProgress
};

// ── Quiz taking & grading (FR-08..FR-13) ──
// Appended below; uses the helpers/exports above.

const { findCourseById: _findCourseById } = require('../models/courseModel');

// Start a quiz attempt in the context of a course section. Returns the quiz's
// questions WITHOUT correct answers, and snapshots the question ids (FR-13).
const startQuizAttempt = async (lmsId, studentId, courseId, sectionIndex) => {
  assertValidObjectId(courseId, 'Course id');

  const { allowed } = await canAccessCourse(lmsId, studentId, courseId);
  if (!allowed) {
    throw createError(403, 'You do not have access to this course');
  }

  const course = await _findCourseById(lmsId, courseId);
  if (!course) {
    throw createError(404, 'Course was not found');
  }

  const index = Number(sectionIndex);
  const section = (course.Sections || [])[index];
  if (!section || section.Section_Type !== 'Quiz') {
    throw createError(404, 'Quiz section was not found');
  }

  const progress = await getOrCreateProgress(lmsId, studentId, courseId);
  if (isSectionLocked(section, indexSections(progress))) {
    throw createError(403, 'This quiz is locked — complete its prerequisites first');
  }

  const quiz = await findQuizById(lmsId, section.Resource_ID);
  if (!quiz) {
    throw createError(404, 'Quiz was not found');
  }

  const questionIds = (quiz.questions || []).map((q) => q._id);

  const submission = await createSubmission({
    LMS_ID: lmsId,
    QuizID: quiz._id,
    StudentId: studentId,
    course_id: courseId,
    section_index: index,
    Status: 'in-progress',
    'Start-time': new Date(),
    questionIdsSnapshot: questionIds,
    question_answers: []
  });

  return {
    submissionId: String(submission._id),
    quizId: String(quiz._id),
    name: quiz.name,
    timeLimit: quiz.time_limit || null,
    passPercentage: quiz.pass_percentage || 0,
    questions: (quiz.questions || []).map((q) => ({
      id: String(q._id),
      questionText: q.questionText,
      questionImage: q.QuestionImage || '',
      questionType: q.questionType,
      points: q.points,
      options: q.questionType === 'MCQ' ? q.Options || [] : undefined
    }))
  };
};

// Submit answers: auto-grade MCQ, store Essay as pending, compute per-learning-
// outcome feedback (FR-12), mark the section complete on pass, trigger cert.
const submitQuizAttempt = async (lmsId, studentId, courseId, sectionIndex, payload) => {
  assertValidObjectId(courseId, 'Course id');

  const { allowed } = await canAccessCourse(lmsId, studentId, courseId);
  if (!allowed) {
    throw createError(403, 'You do not have access to this course');
  }

  const submissionId = payload && payload.submissionId;
  assertValidObjectId(submissionId, 'Submission id');

  const submission = await findSubmissionById(submissionId);
  if (
    !submission ||
    String(submission.StudentId) !== String(studentId) ||
    String(submission.course_id) !== String(courseId)
  ) {
    throw createError(404, 'Quiz attempt was not found');
  }
  if (submission.Status === 'submitted') {
    throw createError(409, 'This quiz attempt was already submitted');
  }

  const course = await _findCourseById(lmsId, courseId);
  const index = Number(sectionIndex);
  const section = course && (course.Sections || [])[index];
  if (!section || section.Section_Type !== 'Quiz') {
    throw createError(404, 'Quiz section was not found');
  }

  const quiz = await findQuizById(lmsId, submission.QuizID);
  if (!quiz) {
    throw createError(404, 'Quiz was not found');
  }

  // FR-13: only accept answers to questions that belong to THIS attempt.
  const allowedIds = new Set((submission.questionIdsSnapshot || []).map(String));
  const answers = Array.isArray(payload.answers) ? payload.answers : [];
  const answerMap = new Map();
  answers.forEach((a) => {
    if (a && a.question_id && allowedIds.has(String(a.question_id))) {
      answerMap.set(String(a.question_id), a.answer);
    }
  });

  const outcomes = new Map(); // name -> { earned, possible }
  const gradedAnswers = [];
  let totalScore = 0;
  let maxScore = 0;
  let hasPending = false;

  (quiz.questions || []).forEach((question) => {
    const qid = String(question._id);
    const points = question.points || 0;
    maxScore += points;

    const outcomeName = question.LearningOutcomeId && question.LearningOutcomeId.name
      ? question.LearningOutcomeId.name
      : 'General';
    const bucket = outcomes.get(outcomeName) || { earned: 0, possible: 0 };
    bucket.possible += points;

    const studentAnswer = answerMap.get(qid);

    if (question.questionType === 'MCQ') {
      // correctAnswer is the index into Options.
      const isCorrect = studentAnswer !== undefined &&
        Number(studentAnswer) === Number(question.correctAnswer);
      const score = isCorrect ? points : 0;
      totalScore += score;
      bucket.earned += score;
      gradedAnswers.push({
        question_id: question._id,
        answer: studentAnswer,
        IsCorrect: isCorrect,
        Score: score,
        pending: false
      });
    } else {
      // Essay — left as a placeholder for later (AI/manual) grading.
      hasPending = true;
      gradedAnswers.push({
        question_id: question._id,
        answer: studentAnswer,
        IsCorrect: null,
        Score: 0,
        pending: true
      });
    }

    outcomes.set(outcomeName, bucket);
  });

  const outcomeBreakdown = Array.from(outcomes.entries()).map(([name, v]) => ({
    learningOutcome: name,
    earned: v.earned,
    possible: v.possible,
    needsReview: v.earned < v.possible
  }));

  submission.question_answers = gradedAnswers;
  submission.totalScore = totalScore;
  submission.maxScore = maxScore;
  submission.outcomeBreakdown = outcomeBreakdown;
  submission.Status = 'submitted';
  submission['End-time'] = new Date();
  await submission.save();

  // Section completion: pass when the (auto-graded) score meets the threshold.
  const scorePercent = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
  const passed = scorePercent >= (quiz.pass_percentage || 0);

  const progress = await getOrCreateProgress(lmsId, studentId, courseId);
  const progressMap = indexSections(progress);
  const existing = progressMap.get(index);
  const sectionEntry = existing || {
    section_index: index,
    section_type: 'Quiz'
  };
  sectionEntry.section_type = 'Quiz';
  sectionEntry.percent = scorePercent;
  sectionEntry.score = scorePercent;
  sectionEntry.quiz_submission_id = submission._id;
  sectionEntry.status = passed ? 'completed' : 'in_progress';
  if (passed && !sectionEntry.completed_at) {
    sectionEntry.completed_at = new Date();
  }
  if (!existing) {
    progress.sections.push(sectionEntry);
  }

  const justCompleted = recomputeCompletion(progress, (course.Sections || []).length);
  await saveProgress(progress);

  if (justCompleted) {
    const { issueIfEligible } = require('./certificateIssuanceService');
    await issueIfEligible(lmsId, studentId, courseId).catch(() => {});
  }

  return {
    submissionId: String(submission._id),
    totalScore,
    maxScore,
    scorePercent,
    passed,
    pendingManualGrading: hasPending,
    outcomeBreakdown,
    sectionStatus: sectionEntry.status,
    courseCompleted: progress.completed
  };
};

const getQuizResult = async (lmsId, studentId, submissionId) => {
  assertValidObjectId(submissionId, 'Submission id');
  const submission = await findSubmissionById(submissionId);
  if (!submission || String(submission.StudentId) !== String(studentId)) {
    throw createError(404, 'Quiz attempt was not found');
  }

  return {
    submissionId: String(submission._id),
    status: submission.Status,
    totalScore: submission.totalScore || 0,
    maxScore: submission.maxScore || 0,
    scorePercent: submission.maxScore
      ? Math.round((submission.totalScore / submission.maxScore) * 100)
      : 0,
    outcomeBreakdown: submission.outcomeBreakdown || [],
    pendingManualGrading: (submission.question_answers || []).some((a) => a.pending)
  };
};

module.exports.startQuizAttempt = startQuizAttempt;
module.exports.submitQuizAttempt = submitQuizAttempt;
module.exports.getQuizResult = getQuizResult;
