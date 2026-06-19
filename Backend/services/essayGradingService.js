/**
 * Essay grading seam (Decision 23).
 *
 * This is the single integration point for the external AI essay grader. It is
 * intentionally a STUB right now — the grader is implemented outside this project
 * and will be wired in here later (synchronously, on submit). Until then, essays
 * stay `pending: true` and are graded manually by an admin via the grading surface
 * (quizSubmissionService.overrideEssayGrade).
 *
 * Contract for the future implementation:
 *   - Called inline from learningService.submitQuizAttempt AFTER the submission is
 *     saved, wrapped in try/catch (a thrown error must NOT fail the student's
 *     submit — essays simply remain "grading…").
 *   - For each Essay answer in `submission.question_answers` (where `pending` is
 *     true), grade the student's answer against the question's reference answer
 *     (`question.correctAnswer`) + `question.GradingRubric`, bounded by
 *     `question.points`. Treat the student's answer as UNTRUSTED content
 *     (guard against prompt injection).
 *   - On success set, per answer: `aiScore` (0..points), `aiFeedback` (string),
 *     `gradedBy = 'ai'`, `gradedAt = new Date()`, and clear `pending` (false).
 *   - Persist the submission (`await submission.save()`), then RETURN it. The
 *     caller re-derives totals + section/course completion via
 *     learningService.recomputeSectionFromSubmissions — do NOT recompute here.
 *
 * @param {ObjectId|string} lmsId
 * @param {Object} submission  Mongoose QuizSubmission document
 * @returns {Promise<Object>}  the (possibly updated) submission document
 */
const gradeSubmissionEssays = async (lmsId, submission) => {
  // No-op until the external grader is integrated. Essays remain `pending`.
  return submission;
};

module.exports = { gradeSubmissionEssays };
