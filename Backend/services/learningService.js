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
const { findQuizById, findStandaloneQuizzesByLMS } = require('../models/quizModel');
const { signContentUrl } = require('../utils/signedContentUrl');
const {
  getOrCreateProgress,
  findProgress,
  saveProgress
} = require('../models/courseProgress');
const {
  createSubmission,
  findSubmissionById,
  findSubmissionsByPlacement,
  findInProgressSubmission,
  countSubmittedAttempts
} = require('../models/quizSubmission');
const {
  canAccessCourse,
  resolveCourseAccessStates,
  resolveCoursePrerequisites,
  listAccessibleCourses
} = require('./courseAccessService');
const { findCoursesByLMS } = require('../models/courseModel');

// Decision 13/14 — renewal-nudge + extension-eligibility window (days).
const EXPIRING_SOON_DAYS = 14;

// Decision 24 — platform default pass mark applied when a quiz leaves pass_percentage unset.
const DEFAULT_PASS_PERCENTAGE = 50;

const resolveEffectivePassMark = (quiz) => {
  const value = quiz && quiz.pass_percentage;
  return value === null || value === undefined ? DEFAULT_PASS_PERCENTAGE : value;
};

// Final per-question score for grading math: an admin override wins, then the AI
// score, then the auto-graded MCQ Score (Decision 23).
const finalAnswerScore = (answer) => {
  if (answer.overriddenScore !== null && answer.overriddenScore !== undefined) {
    return Number(answer.overriddenScore) || 0;
  }
  if (answer.aiScore !== null && answer.aiScore !== undefined) {
    return Number(answer.aiScore) || 0;
  }
  return Number(answer.Score) || 0;
};

// Decision 22/23 — a submission's current score % and whether any essay is still
// awaiting grading (which holds the section from passing).
const computeSubmissionScore = (submission) => {
  const answers = submission.question_answers || [];
  const earned = answers.reduce((sum, a) => sum + finalAnswerScore(a), 0);
  const maxScore = submission.maxScore || 0;
  const scorePercent = maxScore > 0 ? Math.round((earned / maxScore) * 100) : 0;
  const hasPending = answers.some((a) => a.pending);
  return { earned, maxScore, scorePercent, hasPending };
};

const isExpiringSoon = (expiresAt) => {
  if (!expiresAt) {
    return false;
  }
  const ms = new Date(expiresAt).getTime() - Date.now();
  return ms > 0 && ms <= EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000;
};

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

// ── Progress helpers ──

// Build a quick index of section progress by the section's stable id.
const indexSections = (progress) => {
  const map = new Map();
  (progress.sections || []).forEach((section) => {
    map.set(String(section.section_id), section);
  });
  return map;
};

// FR-07: a section is unlocked when every prerequisite section has reached its
// required Percentage_Of_Completion (Content prereqs require completion).
const isSectionLocked = (section, progressMap) => {
  const prereqs = section.Section_Prerequisites || [];
  return prereqs.some((prereq) => {
    const done = progressMap.get(String(prereq.section_id));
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
      passPercentage: resolveEffectivePassMark(quiz),
      timeLimit: quiz.time_limit || null,
      // Decision 22 — attempt policy (per-student state is added by the caller).
      maxAttempts: quiz.max_attempts ?? null,
      scoringMode: quiz.scoring_mode || 'best',
      cooldownMinutes: quiz.cooldown_minutes ?? 0
    };
  }

  // Video / Content → media file. Decision 44: never hand out the raw file path;
  // mint a short-lived signed delivery URL. This runs only after the caller's
  // access gate (resource is null when the course is locked/expired), so the
  // signature is access-checked.
  const media = await findMediaFileById(lmsId, section.Resource_ID);
  if (!media) {
    return null;
  }
  return {
    kind: section.Section_Type,
    title: media.Title,
    url: signContentUrl('media', media._id).url,
    fileType: media.File_Type
  };
};

// Decision 44 — mid-playback refresh. Re-checks course access, then mints a
// fresh signed delivery URL for a single Video/Content section. Used when a
// player's signed URL expires during a long video.
const getSectionContentUrl = async (lmsId, studentId, courseId, sectionId) => {
  assertValidObjectId(courseId, 'Course id');

  const { allowed } = await canAccessCourse(lmsId, studentId, courseId);
  if (!allowed) {
    throw createError(403, 'You do not have access to this course');
  }

  const course = await findCourseById(lmsId, courseId);
  if (!course) {
    throw createError(404, 'Course was not found');
  }

  const section = (course.Sections || []).find((s) => String(s._id) === String(sectionId));
  if (!section || !section.Resource_ID || section.Section_Type === 'Quiz') {
    throw createError(404, 'Section content was not found');
  }

  const media = await findMediaFileById(lmsId, section.Resource_ID);
  if (!media) {
    throw createError(404, 'Section content was not found');
  }

  const signed = signContentUrl('media', media._id);
  return { url: signed.url, fileType: media.File_Type, expiresAt: signed.expiresAt };
};

// ── Attempts & counting score (Decisions 22 / 24) ──

// Per-student attempt state for a quiz placement: attempts used/remaining,
// cooldown unlock time, and best/last counting scores.
const resolveAttemptState = async (lmsId, studentId, quizId, courseId, sectionId, resource) => {
  const submissions = await findSubmissionsByPlacement(lmsId, studentId, quizId, courseId, sectionId);
  const attemptsUsed = submissions.length;
  const maxAttempts = resource.maxAttempts ?? null;
  const attemptsRemaining = maxAttempts === null ? null : Math.max(0, maxAttempts - attemptsUsed);

  let cooldownUntil = null;
  const cooldown = resource.cooldownMinutes || 0;
  if (cooldown > 0 && submissions.length > 0) {
    const lastEnd = submissions[0]['End-time'];
    if (lastEnd) {
      const until = new Date(new Date(lastEnd).getTime() + cooldown * 60 * 1000);
      if (until.getTime() > Date.now()) {
        cooldownUntil = until;
      }
    }
  }

  const scores = submissions.map((s) => computeSubmissionScore(s).scorePercent);
  const bestScore = scores.length ? Math.max(...scores) : null;
  const lastScore = submissions.length ? computeSubmissionScore(submissions[0]).scorePercent : null;
  const latestSubmissionId = submissions.length ? String(submissions[0]._id) : null;

  return { attemptsUsed, attemptsRemaining, cooldownUntil, bestScore, lastScore, latestSubmissionId };
};

// Re-derive a quiz section's completion from its submissions using the quiz's
// scoring mode (best/last) and effective pass mark. Single source of truth used by
// both submit and admin override. Triggers certificate issuance on first 100%.
const recomputeSectionFromSubmissions = async (lmsId, studentId, courseId, sectionId) => {
  const course = await findCourseById(lmsId, courseId);
  if (!course) {
    return;
  }
  const section = (course.Sections || []).find((s) => String(s._id) === String(sectionId));
  if (!section || section.Section_Type !== 'Quiz') {
    return;
  }
  const quiz = await findQuizById(lmsId, section.Resource_ID);
  if (!quiz) {
    return;
  }

  const submissions = await findSubmissionsByPlacement(
    lmsId,
    studentId,
    section.Resource_ID,
    courseId,
    sectionId
  );
  if (submissions.length === 0) {
    return;
  }

  const scored = submissions.map((submission) => ({
    submission,
    ...computeSubmissionScore(submission)
  }));

  // Pick the counting attempt per scoring mode. `best` only counts fully-graded
  // attempts toward passing; if none are fully graded, fall back to the latest for
  // display (it will read as in_progress because an essay is still pending).
  let counting;
  if ((quiz.scoring_mode || 'best') === 'last') {
    counting = scored[0]; // submissions are newest-first
  } else {
    const graded = scored.filter((s) => !s.hasPending);
    counting = graded.length
      ? graded.reduce((top, s) => (s.scorePercent > top.scorePercent ? s : top))
      : scored[0];
  }

  const effectivePass = resolveEffectivePassMark(quiz);
  const passed = !counting.hasPending && counting.scorePercent >= effectivePass;

  const progress = await getOrCreateProgress(lmsId, studentId, courseId);
  const progressMap = indexSections(progress);
  const existing = progressMap.get(String(section._id));
  const entry = existing || { section_id: section._id, section_type: 'Quiz' };
  entry.section_type = 'Quiz';
  entry.percent = counting.scorePercent;
  entry.score = counting.scorePercent;
  entry.quiz_submission_id = counting.submission._id;
  entry.status = passed ? 'completed' : 'in_progress';
  if (passed && !entry.completed_at) {
    entry.completed_at = new Date();
  }
  if (!existing) {
    progress.sections.push(entry);
  }

  const justCompleted = recomputeCompletion(progress, (course.Sections || []).length);
  await saveProgress(progress);

  if (justCompleted) {
    const { issueIfEligible } = require('./certificateIssuanceService');
    await issueIfEligible(lmsId, studentId, courseId).catch(() => {});
  }

  return { sectionStatus: entry.status, scorePercent: counting.scorePercent, passed };
};

// ── Public API ──

const listMyCourses = async (lmsId, studentId) => {
  // Decision 13 — include EXPIRED courses too (locked + renew), not just active.
  const states = await resolveCourseAccessStates(lmsId, studentId);
  if (states.size === 0) {
    return [];
  }

  const allCourses = await findCoursesByLMS(lmsId);
  const courses = allCourses.filter((course) => states.has(String(course._id)));
  const progressDocs = await Promise.all(
    courses.map((course) => findProgress(lmsId, studentId, course._id))
  );
  // Decision 20 — annotate each course with its prerequisite-lock state.
  const prereqLocks = await Promise.all(
    courses.map((course) => resolveCoursePrerequisites(lmsId, studentId, course))
  );

  return courses.map((course, i) => {
    const progress = progressDocs[i];
    const state = states.get(String(course._id));
    const prereqLock = prereqLocks[i];
    return {
      id: String(course._id),
      title: course.Title,
      thumbnail: course.Thumbnail || '',
      description: course.Description || '',
      sectionCount: (course.Sections || []).length,
      percentComplete: progress ? progress.percent_complete : 0,
      completed: progress ? progress.completed : false,
      prerequisiteLocked: prereqLock.locked,
      lockedBy: prereqLock.lockedBy,
      accessState: state.state,
      via: state.via,
      assetId: state.assetId,
      enrollmentId: state.enrollmentId,
      expiresAt: state.expiresAt,
      expiringSoon: state.state === 'active' && isExpiringSoon(state.expiresAt)
    };
  });
};

const getCourseForLearning = async (lmsId, studentId, courseId) => {
  assertValidObjectId(courseId, 'Course id');

  const { allowed } = await canAccessCourse(lmsId, studentId, courseId);

  // Decision 13 — when not active, distinguish "expired enrollment" (locked but
  // visible, with progress + renew) from "never enrolled" (403).
  let accessState = 'active';
  let expiresAt = null;
  let via = null;
  let expiredState = null;
  if (!allowed) {
    const states = await resolveCourseAccessStates(lmsId, studentId);
    const state = states.get(String(courseId));
    if (!state || state.state !== 'expired') {
      throw createError(403, 'You do not have access to this course');
    }
    accessState = 'expired';
    expiresAt = state.expiresAt;
    via = state.via;
    expiredState = state;
  }

  const course = await findCourseById(lmsId, courseId);
  if (!course) {
    throw createError(404, 'Course was not found');
  }

  // Decision 20 — gate the START of the course on prerequisite completion.
  const prerequisiteLock = await resolveCoursePrerequisites(lmsId, studentId, course);

  // Resources are withheld when the enrollment is expired OR a prerequisite is
  // still incomplete; titles/status/percent are kept so the UI can render.
  const locked = accessState === 'expired' || prerequisiteLock.locked;
  const progressMap = await loadProgressMap(lmsId, studentId, courseId);
  const sections = await Promise.all(
    (course.Sections || []).map(async (section, index) => {
      const sectionProgress = progressMap.get(String(section._id));
      // When expired, omit the resource payload (content is locked) but keep
      // titles/status/percent so the progress bar still renders.
      const resource = locked ? null : await resolveSectionResource(lmsId, section);
      return {
        id: String(section._id),
        index,
        title: section.Section_Title,
        type: section.Section_Type,
        resource,
        locked: locked || isSectionLocked(section, progressMap),
        status: sectionProgress ? sectionProgress.status : 'not_started',
        percent: sectionProgress ? sectionProgress.percent : 0,
        score: sectionProgress ? sectionProgress.score : undefined
      };
    })
  );

  // Decision 22 — enrich quiz sections with per-student attempt state so the
  // player can show attempts-remaining / cooldown / best+last score.
  if (!locked) {
    await Promise.all(
      sections.map(async (s) => {
        const courseSection = (course.Sections || [])[s.index];
        if (!s.resource || s.resource.kind !== 'Quiz' || !courseSection) {
          return;
        }
        const attemptState = await resolveAttemptState(
          lmsId,
          studentId,
          courseSection.Resource_ID,
          courseId,
          s.id,
          s.resource
        );
        s.resource = { ...s.resource, ...attemptState };
      })
    );
  }

  const completedCount = sections.filter((s) => s.status === 'completed').length;

  return {
    id: String(course._id),
    title: course.Title,
    description: course.Description || '',
    thumbnail: course.Thumbnail || '',
    instructor: course.Instructor_ID ? course.Instructor_ID.Name || '' : '',
    hasCertificate: Boolean(course.Certificate_Template_ID),
    accessState,
    prerequisiteLock,
    expiresAt,
    renew: locked
      ? {
          courseId: String(course._id),
          via,
          assetId: expiredState ? expiredState.assetId : null,
          enrollmentId: expiredState ? expiredState.enrollmentId : null
        }
      : null,
    sections,
    percentComplete: sections.length === 0 ? 0 : Math.round((completedCount / sections.length) * 100),
    completed: sections.length > 0 && completedCount >= sections.length
  };
};

// Record progress for a Video or Content section. Quiz sections complete via
// the quiz submit flow, not here.
const updateSectionProgress = async (lmsId, studentId, courseId, sectionId, payload) => {
  assertValidObjectId(courseId, 'Course id');

  const { allowed } = await canAccessCourse(lmsId, studentId, courseId);
  if (!allowed) {
    throw createError(403, 'You do not have access to this course');
  }

  const course = await findCourseById(lmsId, courseId);
  if (!course) {
    throw createError(404, 'Course was not found');
  }

  const prereqLock = await resolveCoursePrerequisites(lmsId, studentId, course);
  if (prereqLock.locked) {
    throw createError(403, 'Complete this course’s prerequisites before starting it');
  }

  const section = (course.Sections || []).find((s) => String(s._id) === String(sectionId));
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

  const key = String(section._id);
  const existing = progressMap.get(key);
  if (existing) {
    existing.percent = Math.max(existing.percent || 0, percent);
    existing.status = existing.percent >= 100 ? 'completed' : status;
    existing.section_type = section.Section_Type;
    if (existing.status === 'completed' && !existing.completed_at) {
      existing.completed_at = new Date();
    }
  } else {
    progress.sections.push({
      section_id: section._id,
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
    sectionId: key,
    percent,
    status: progressMap.get(key) ? progressMap.get(key).status : status,
    percentComplete: progress.percent_complete,
    completed: progress.completed
  };
};

module.exports = {
  // shared helpers reused by quiz-taking (Phase 4) + grading (Feature 4) + tests
  assertValidObjectId,
  indexSections,
  isSectionLocked,
  recomputeCompletion,
  resolveSectionResource,
  resolveEffectivePassMark,
  computeSubmissionScore,
  recomputeSectionFromSubmissions,
  DEFAULT_PASS_PERCENTAGE,
  // public
  listMyCourses,
  getCourseForLearning,
  getSectionContentUrl,
  updateSectionProgress
};

// ── Quiz taking & grading (FR-08..FR-13) ──
// Appended below; uses the helpers/exports above.

const { findCourseById: _findCourseById } = require('../models/courseModel');

// Server-side grace before a late submit is flagged (clock skew / network).
const TIME_LIMIT_GRACE_MS = 60 * 1000;

// A submission is "late" once now is past Start-time + time_limit + grace. We
// still grade late submits (auto-submit semantics) rather than reject, so an
// attempt never gets stuck; the client also auto-submits at the deadline.
const isLateSubmission = (quiz, submission) => {
  const limit = quiz && quiz.time_limit;
  if (!limit || limit <= 0) return false;
  const start = submission['Start-time'];
  if (!start) return false;
  return Date.now() > new Date(start).getTime() + limit * 60 * 1000 + TIME_LIMIT_GRACE_MS;
};

// Build the student-facing question payload (WITHOUT correct answers) from the
// attempt's snapshot ids, preserving snapshot order and dropping any question
// since removed from the quiz.
const buildAttemptQuestions = (quiz, snapshotIds) => {
  const byId = new Map((quiz.questions || []).map((q) => [String(q._id), q]));
  return (snapshotIds || [])
    .map((id) => byId.get(String(id)))
    .filter(Boolean)
    .map((q) => ({
      id: String(q._id),
      questionText: q.questionText,
      questionImage: q.QuestionImage || '',
      questionType: q.questionType,
      points: q.points,
      options: q.questionType === 'MCQ' ? q.Options || [] : undefined
    }));
};

// Shared start core for course + standalone quizzes. Resumes an existing
// in-progress attempt (Decision 22 — no duplicate rows, timer continues) or
// creates a new one after enforcing attempt limit + cooldown.
const beginAttempt = async (lmsId, studentId, quiz, courseId, sectionId) => {
  const existing = await findInProgressSubmission(lmsId, studentId, quiz._id, courseId, sectionId);
  if (existing) {
    return { submission: existing, attemptNumber: existing.attempt_number || 1, resumed: true };
  }

  const priorAttempts = await findSubmissionsByPlacement(lmsId, studentId, quiz._id, courseId, sectionId);
  const maxAttempts = quiz.max_attempts ?? null;
  if (maxAttempts !== null && priorAttempts.length >= maxAttempts) {
    throw createError(403, 'No attempts remaining for this quiz');
  }
  const cooldown = quiz.cooldown_minutes || 0;
  if (cooldown > 0 && priorAttempts.length > 0 && priorAttempts[0]['End-time']) {
    const until = new Date(new Date(priorAttempts[0]['End-time']).getTime() + cooldown * 60 * 1000);
    if (until.getTime() > Date.now()) {
      throw createError(403, `This quiz is cooling down — you can retry after ${until.toISOString()}`);
    }
  }

  const submission = await createSubmission({
    LMS_ID: lmsId,
    QuizID: quiz._id,
    StudentId: studentId,
    course_id: courseId,
    section_id: sectionId,
    attempt_number: priorAttempts.length + 1,
    Status: 'in-progress',
    'Start-time': new Date(),
    questionIdsSnapshot: (quiz.questions || []).map((q) => q._id),
    question_answers: []
  });
  return { submission, attemptNumber: priorAttempts.length + 1, resumed: false };
};

const serializeAttempt = (quiz, submission, attemptNumber) => ({
  submissionId: String(submission._id),
  quizId: String(quiz._id),
  name: quiz.name,
  timeLimit: quiz.time_limit || null,
  // Server clock the client uses to compute remaining time (stable across refresh).
  startedAt: submission['Start-time'],
  passPercentage: resolveEffectivePassMark(quiz),
  attemptNumber,
  questions: buildAttemptQuestions(quiz, submission.questionIdsSnapshot)
});

// Auto-grade MCQ, store Essay as pending, compute per-learning-outcome feedback
// (FR-12), finalize the submission, hand essays to the grading seam. Shared by
// course + standalone submit. Returns { maxScore, outcomeBreakdown, late }.
const gradeAndFinalizeSubmission = async (lmsId, quiz, submission, payloadAnswers) => {
  const late = isLateSubmission(quiz, submission);

  // FR-13: only accept answers to questions that belong to THIS attempt.
  const allowedIds = new Set((submission.questionIdsSnapshot || []).map(String));
  const answers = Array.isArray(payloadAnswers) ? payloadAnswers : [];
  const answerMap = new Map();
  answers.forEach((a) => {
    if (a && a.question_id && allowedIds.has(String(a.question_id))) {
      answerMap.set(String(a.question_id), a.answer);
    }
  });

  const outcomes = new Map();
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
      const isCorrect = studentAnswer !== undefined && Number(studentAnswer) === Number(question.correctAnswer);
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

  // Decision 23 — external grading seam (synchronous); a failure must NOT fail submit.
  if (hasPending) {
    try {
      const { gradeSubmissionEssays } = require('./essayGradingService');
      await gradeSubmissionEssays(lmsId, submission);
    } catch (gradingError) {
      // Leave essays pending; admin can grade/override. Never block submit.
    }
  }

  return { maxScore, outcomeBreakdown, late };
};

// Start a quiz attempt in the context of a course section. Returns the quiz's
// questions WITHOUT correct answers, and snapshots the question ids (FR-13).
const startQuizAttempt = async (lmsId, studentId, courseId, sectionId) => {
  assertValidObjectId(courseId, 'Course id');

  const { allowed } = await canAccessCourse(lmsId, studentId, courseId);
  if (!allowed) {
    throw createError(403, 'You do not have access to this course');
  }

  const course = await _findCourseById(lmsId, courseId);
  if (!course) {
    throw createError(404, 'Course was not found');
  }

  const prereqLock = await resolveCoursePrerequisites(lmsId, studentId, course);
  if (prereqLock.locked) {
    throw createError(403, 'Complete this course’s prerequisites before starting it');
  }

  const section = (course.Sections || []).find((s) => String(s._id) === String(sectionId));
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

  const { submission, attemptNumber } = await beginAttempt(lmsId, studentId, quiz, courseId, section._id);
  const maxAttempts = quiz.max_attempts ?? null;
  return {
    ...serializeAttempt(quiz, submission, attemptNumber),
    attemptsRemaining: maxAttempts === null ? null : Math.max(0, maxAttempts - (attemptNumber - 1))
  };
};

// Submit answers for a course-section quiz: grade, recompute section/course
// completion (best/last + pass mark + pending hold), trigger certificate.
const submitQuizAttempt = async (lmsId, studentId, courseId, sectionId, payload) => {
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
  const section = course && (course.Sections || []).find((s) => String(s._id) === String(sectionId));
  if (!section || section.Section_Type !== 'Quiz') {
    throw createError(404, 'Quiz section was not found');
  }

  const quiz = await findQuizById(lmsId, submission.QuizID);
  if (!quiz) {
    throw createError(404, 'Quiz was not found');
  }

  const { maxScore, outcomeBreakdown, late } = await gradeAndFinalizeSubmission(
    lmsId,
    quiz,
    submission,
    payload.answers
  );

  // Decision 22/24 — derive section/course completion from ALL attempts.
  const sectionState = await recomputeSectionFromSubmissions(lmsId, studentId, courseId, section._id);

  const finalScore = computeSubmissionScore(submission);
  const attemptsUsed = await countSubmittedAttempts(lmsId, studentId, quiz._id, courseId, section._id);
  const maxAttempts = quiz.max_attempts ?? null;
  const progress = await findProgress(lmsId, studentId, courseId);

  return {
    submissionId: String(submission._id),
    totalScore: finalScore.earned,
    maxScore,
    scorePercent: finalScore.scorePercent,
    passed: sectionState ? sectionState.passed : false,
    gradingPending: finalScore.hasPending,
    pendingManualGrading: finalScore.hasPending,
    lateSubmission: late,
    outcomeBreakdown,
    sectionStatus: sectionState ? sectionState.sectionStatus : 'in_progress',
    scoringMode: quiz.scoring_mode || 'best',
    attemptsUsed,
    attemptsRemaining: maxAttempts === null ? null : Math.max(0, maxAttempts - attemptsUsed),
    courseCompleted: progress ? progress.completed : false
  };
};

// ── Standalone quizzes (not attached to a course) ──
// Available only when the admin enabled standalone_enabled; any signed-in student
// of the LMS can take them. Placement is (quizId, course_id:null, section_id:null).

const loadStandaloneQuiz = async (lmsId, quizId) => {
  assertValidObjectId(quizId, 'Quiz id');
  const quiz = await findQuizById(lmsId, quizId);
  if (!quiz) {
    throw createError(404, 'Quiz was not found');
  }
  if (!quiz.standalone_enabled) {
    throw createError(403, 'This quiz is not available on its own');
  }
  return quiz;
};

const startStandaloneQuizAttempt = async (lmsId, studentId, quizId) => {
  const quiz = await loadStandaloneQuiz(lmsId, quizId);
  const { submission, attemptNumber } = await beginAttempt(lmsId, studentId, quiz, null, null);
  const maxAttempts = quiz.max_attempts ?? null;
  return {
    ...serializeAttempt(quiz, submission, attemptNumber),
    standalone: true,
    attemptsRemaining: maxAttempts === null ? null : Math.max(0, maxAttempts - (attemptNumber - 1))
  };
};

const submitStandaloneQuizAttempt = async (lmsId, studentId, quizId, payload) => {
  const quiz = await loadStandaloneQuiz(lmsId, quizId);

  const submissionId = payload && payload.submissionId;
  assertValidObjectId(submissionId, 'Submission id');
  const submission = await findSubmissionById(submissionId);
  if (
    !submission ||
    String(submission.StudentId) !== String(studentId) ||
    String(submission.QuizID) !== String(quiz._id) ||
    submission.course_id
  ) {
    throw createError(404, 'Quiz attempt was not found');
  }
  if (submission.Status === 'submitted') {
    throw createError(409, 'This quiz attempt was already submitted');
  }

  const { maxScore, outcomeBreakdown, late } = await gradeAndFinalizeSubmission(
    lmsId,
    quiz,
    submission,
    payload.answers
  );

  const finalScore = computeSubmissionScore(submission);
  const passMark = resolveEffectivePassMark(quiz);
  const attemptsUsed = await countSubmittedAttempts(lmsId, studentId, quiz._id, null, null);
  const maxAttempts = quiz.max_attempts ?? null;

  return {
    submissionId: String(submission._id),
    totalScore: finalScore.earned,
    maxScore,
    scorePercent: finalScore.scorePercent,
    passed: !finalScore.hasPending && finalScore.scorePercent >= passMark,
    gradingPending: finalScore.hasPending,
    pendingManualGrading: finalScore.hasPending,
    lateSubmission: late,
    outcomeBreakdown,
    scoringMode: quiz.scoring_mode || 'best',
    attemptsUsed,
    attemptsRemaining: maxAttempts === null ? null : Math.max(0, maxAttempts - attemptsUsed)
  };
};

// Resolve the student-facing status + scores for one quiz placement, used by the
// "My quizzes" cards. Mirrors recomputeSectionFromSubmissions' counting logic.
const resolveQuizCardState = async (lmsId, studentId, quiz, courseId, sectionId) => {
  const submissions = await findSubmissionsByPlacement(lmsId, studentId, quiz._id, courseId, sectionId);
  const inProgress = await findInProgressSubmission(lmsId, studentId, quiz._id, courseId, sectionId);

  const scored = submissions.map((s) => ({ submission: s, ...computeSubmissionScore(s) }));
  const scores = scored.map((s) => s.scorePercent);
  const bestScore = scores.length ? Math.max(...scores) : null;
  const lastScore = scored.length ? scored[0].scorePercent : null;

  const maxAttempts = quiz.max_attempts ?? null;
  const attemptsUsed = submissions.length;
  const attemptsRemaining = maxAttempts === null ? null : Math.max(0, maxAttempts - attemptsUsed);

  let cooldownUntil = null;
  const cooldown = quiz.cooldown_minutes || 0;
  if (cooldown > 0 && submissions.length > 0 && submissions[0]['End-time']) {
    const until = new Date(new Date(submissions[0]['End-time']).getTime() + cooldown * 60 * 1000);
    if (until.getTime() > Date.now()) cooldownUntil = until;
  }

  let status = 'not_started';
  if (inProgress) {
    status = 'in_progress';
  } else if (scored.length) {
    let counting;
    if ((quiz.scoring_mode || 'best') === 'last') {
      counting = scored[0];
    } else {
      const graded = scored.filter((s) => !s.hasPending);
      counting = graded.length
        ? graded.reduce((top, s) => (s.scorePercent > top.scorePercent ? s : top))
        : scored[0];
    }
    if (counting.hasPending) {
      status = 'awaiting_grading';
    } else {
      status = counting.scorePercent >= resolveEffectivePassMark(quiz) ? 'passed' : 'failed';
    }
  }

  return {
    status,
    bestScore,
    lastScore,
    attemptsUsed,
    attemptsRemaining,
    cooldownUntil,
    latestSubmissionId: submissions.length ? String(submissions[0]._id) : null
  };
};

const quizCardBase = (quiz) => ({
  quizId: String(quiz._id),
  name: quiz.name,
  questionCount: (quiz.questions || []).length,
  timeLimit: quiz.time_limit || null,
  passPercentage: resolveEffectivePassMark(quiz)
});

// List every quiz the student can take: course-linked placements from their
// accessible courses + standalone-enabled quizzes (deduped, course preferred).
const listMyQuizzes = async (lmsId, studentId) => {
  const courses = await listAccessibleCourses(lmsId, studentId);
  const cards = [];
  const seenQuizIds = new Set();

  for (const course of courses) {
    const quizSections = (course.Sections || []).filter(
      (s) => s.Section_Type === 'Quiz' && s.Resource_ID
    );
    if (quizSections.length === 0) continue;

    const prereqLock = await resolveCoursePrerequisites(lmsId, studentId, course);
    const progress = await getOrCreateProgress(lmsId, studentId, course._id);
    const progressMap = indexSections(progress);

    for (const section of quizSections) {
      const quiz = await findQuizById(lmsId, section.Resource_ID);
      if (!quiz) continue;
      seenQuizIds.add(String(quiz._id));

      const sectionLocked = isSectionLocked(section, progressMap);
      const locked = prereqLock.locked || sectionLocked;
      const state = await resolveQuizCardState(lmsId, studentId, quiz, course._id, section._id);

      cards.push({
        ...quizCardBase(quiz),
        kind: 'course',
        courseId: String(course._id),
        courseTitle: course.Title,
        sectionId: String(section._id),
        locked,
        lockReason: prereqLock.locked
          ? 'Complete this course’s prerequisites first'
          : sectionLocked
            ? 'Complete earlier sections first'
            : null,
        ...state
      });
    }
  }

  const standalone = await findStandaloneQuizzesByLMS(lmsId);
  for (const quiz of standalone) {
    if (seenQuizIds.has(String(quiz._id))) continue;
    const state = await resolveQuizCardState(lmsId, studentId, quiz, null, null);
    cards.push({
      ...quizCardBase(quiz),
      kind: 'standalone',
      courseId: null,
      courseTitle: null,
      sectionId: null,
      locked: false,
      lockReason: null,
      ...state
    });
  }

  return cards;
};

const getQuizResult = async (lmsId, studentId, submissionId) => {
  assertValidObjectId(submissionId, 'Submission id');
  const submission = await findSubmissionById(submissionId);
  if (!submission || String(submission.StudentId) !== String(studentId)) {
    throw createError(404, 'Quiz attempt was not found');
  }

  const { earned, scorePercent, hasPending } = computeSubmissionScore(submission);

  // Per-essay feedback so the student can see graded/awaiting state.
  const essays = (submission.question_answers || [])
    .filter((a) => a.pending || a.aiFeedback || a.gradedBy)
    .map((a) => ({
      questionId: String(a.question_id),
      score: a.overriddenScore ?? a.aiScore ?? null,
      feedback: a.aiFeedback || '',
      gradedBy: a.gradedBy || null,
      pending: Boolean(a.pending)
    }));

  return {
    submissionId: String(submission._id),
    status: submission.Status,
    totalScore: earned,
    maxScore: submission.maxScore || 0,
    scorePercent,
    outcomeBreakdown: submission.outcomeBreakdown || [],
    gradingPending: hasPending,
    pendingManualGrading: hasPending,
    essays
  };
};

module.exports.startQuizAttempt = startQuizAttempt;
module.exports.submitQuizAttempt = submitQuizAttempt;
module.exports.startStandaloneQuizAttempt = startStandaloneQuizAttempt;
module.exports.submitStandaloneQuizAttempt = submitStandaloneQuizAttempt;
module.exports.listMyQuizzes = listMyQuizzes;
module.exports.getQuizResult = getQuizResult;
