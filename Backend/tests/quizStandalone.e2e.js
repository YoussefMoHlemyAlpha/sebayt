/**
 * End-to-end verification for standalone quizzes + the new quiz fixes:
 *   - standalone start requires standalone_enabled
 *   - start RESUMES an existing in-progress attempt (no duplicate rows)
 *   - submit auto-grades MCQ, holds essays pending
 *   - listMyQuizzes surfaces the standalone quiz with the right status
 *   - server-side time-limit: a late submit still grades but flags lateSubmission
 *
 * Run with:  node tests/quizStandalone.e2e.js
 */

const assert = require('assert');
const mongoose = require('mongoose');

const run = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sebayt';
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });

  const { Quiz } = require('../models/quizModel');
  const { Question } = require('../models/questionModel');
  const { QuizSubmission } = require('../models/quizSubmission');
  const learning = require('../services/learningService');

  const lmsId = new mongoose.Types.ObjectId();
  const studentId = new mongoose.Types.ObjectId();
  const created = [];

  const cleanup = async () => {
    await Promise.all([
      Quiz.deleteMany({ LMS_ID: lmsId }),
      Question.deleteMany({ LMS_ID: lmsId }),
      QuizSubmission.deleteMany({ LMS_ID: lmsId })
    ]);
  };

  try {
    await cleanup();

    const mcq = await Question.create({
      LMS_ID: lmsId,
      questionText: '2 + 2 = ?',
      questionType: 'MCQ',
      points: 10,
      Options: ['3', '4', '5'],
      correctAnswer: 1
    });
    const essay = await Question.create({
      LMS_ID: lmsId,
      questionText: 'Explain addition.',
      questionType: 'Essay',
      points: 10,
      GradingRubric: 'Mentions combining quantities.'
    });

    // A non-standalone quiz must be rejected.
    const privateQuiz = await Quiz.create({
      LMS_ID: lmsId,
      name: 'Private',
      total_points: 10,
      standalone_enabled: false,
      questions: [mcq._id]
    });
    await assert.rejects(
      () => learning.startStandaloneQuizAttempt(lmsId, studentId, privateQuiz._id),
      /not available on its own/i
    );
    console.log('  ✓ non-standalone quiz is rejected');

    const quiz = await Quiz.create({
      LMS_ID: lmsId,
      name: 'Practice quiz',
      total_points: 20,
      pass_percentage: 50,
      max_attempts: null,
      standalone_enabled: true,
      questions: [mcq._id, essay._id]
    });

    // Start, then start again → must RESUME the same attempt (Decision 22 fix).
    const a1 = await learning.startStandaloneQuizAttempt(lmsId, studentId, quiz._id);
    const a2 = await learning.startStandaloneQuizAttempt(lmsId, studentId, quiz._id);
    assert.strictEqual(a1.submissionId, a2.submissionId, 'resume returns the same attempt');
    const inProgressCount = await QuizSubmission.countDocuments({
      LMS_ID: lmsId,
      StudentId: studentId,
      QuizID: quiz._id,
      Status: 'in-progress'
    });
    assert.strictEqual(inProgressCount, 1, 'no duplicate in-progress rows');
    assert.strictEqual(a1.questions.length, 2);
    assert.ok(a1.questions.every((q) => !('correctAnswer' in q)), 'no answers leaked');
    console.log('  ✓ start resumes the in-progress attempt (no duplicates, no answers leaked)');

    // Submit: MCQ correct (10/20), essay pending.
    const result = await learning.submitStandaloneQuizAttempt(lmsId, studentId, quiz._id, {
      submissionId: a1.submissionId,
      answers: [
        { question_id: String(mcq._id), answer: 1 },
        { question_id: String(essay._id), answer: 'Adding combines quantities.' }
      ]
    });
    assert.strictEqual(result.scorePercent, 50, 'MCQ scored, essay pending counts 0 of 20 → 50%? ');
    assert.strictEqual(result.gradingPending, true, 'essay holds grading');
    assert.strictEqual(result.passed, false, 'pending essay blocks pass');
    console.log('  ✓ submit auto-grades MCQ and holds essay pending');

    // listMyQuizzes shows it as a standalone card awaiting grading.
    const myQuizzes = await learning.listMyQuizzes(lmsId, studentId);
    const card = myQuizzes.find((q) => String(q.quizId) === String(quiz._id));
    assert.ok(card, 'standalone quiz appears in my quizzes');
    assert.strictEqual(card.kind, 'standalone');
    assert.strictEqual(card.courseId, null);
    assert.strictEqual(card.status, 'awaiting_grading');
    assert.strictEqual(card.timeLimit, null, 'no time limit surfaced as null');
    assert.ok(card.latestSubmissionId, 'latest submission id present for "view"');
    console.log('  ✓ listMyQuizzes surfaces the standalone card (awaiting grading)');

    // Time-limit: a fresh attempt whose Start-time is well in the past must flag late.
    const timed = await Quiz.create({
      LMS_ID: lmsId,
      name: 'Timed quiz',
      total_points: 10,
      time_limit: 5,
      standalone_enabled: true,
      questions: [mcq._id]
    });
    const ta = await learning.startStandaloneQuizAttempt(lmsId, studentId, timed._id);
    await QuizSubmission.updateOne(
      { _id: ta.submissionId },
      { $set: { 'Start-time': new Date(Date.now() - 60 * 60 * 1000) } } // 1h ago
    );
    const lateResult = await learning.submitStandaloneQuizAttempt(lmsId, studentId, timed._id, {
      submissionId: ta.submissionId,
      answers: [{ question_id: String(mcq._id), answer: 1 }]
    });
    assert.strictEqual(lateResult.lateSubmission, true, 'late submit is flagged');
    assert.strictEqual(lateResult.scorePercent, 100, 'late submit is still graded');
    console.log('  ✓ server flags a late submit (still graded)');

    console.log('\n✅ Standalone quiz E2E passed!');
  } finally {
    await cleanup();
    await mongoose.disconnect();
  }
};

run().catch(async (error) => {
  console.error('❌ Standalone quiz E2E failed:', error);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
