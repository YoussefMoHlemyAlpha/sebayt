const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;
const Mixed = Schema.Types.Mixed;

const questionAnswerSchema = new Schema(
  {
    question_id: ObjectId,
    answer: Mixed,
    IsCorrect: Boolean,
    Score: Number,
    // Essay grading (Decision 23). Essays stay pending until graded by the
    // external AI grading seam OR an admin override. The FINAL per-question score
    // is overriddenScore ?? aiScore ?? Score (Score holds MCQ auto-grade).
    pending: { type: Boolean, default: false },
    aiScore: { type: Number, default: null },
    aiFeedback: { type: String, default: '' },
    overriddenScore: { type: Number, default: null },
    gradedBy: { type: String, enum: ['ai', 'admin', null], default: null },
    gradedAt: { type: Date }
  },
  { _id: false }
);

const quizSubmissionSchema = new Schema(
  {
    LMS_ID: ObjectId,
    QuizID: ObjectId,
    StudentId: ObjectId,
    course_id: ObjectId,
    section_id: ObjectId,
    // Decision 22 — which attempt this is for the (student, quiz, course, section) placement.
    attempt_number: { type: Number, default: 1 },
    Status: String, // 'in-progress' | 'submitted'
    'Start-time': Date,
    'End-time': Date,
    totalScore: Number,
    maxScore: Number,
    // Snapshot of the question ids issued at start — enforces FR-13 (an answer
    // must belong to a question active in THIS quiz session).
    questionIdsSnapshot: [ObjectId],
    // Per-learning-outcome score breakdown for FR-12 feedback.
    outcomeBreakdown: Mixed,
    question_answers: [questionAnswerSchema]
  },
  { timestamps: true }
);

const QuizSubmission = mongoose.model('QuizSubmission', quizSubmissionSchema, 'quiz_submissions');

const createSubmission = async (data) => {
  return QuizSubmission.create(data);
};

const findSubmissionById = async (id) => {
  return QuizSubmission.findById(id);
};

const findSubmissionsByStudentAndQuiz = async (studentId, quizId) => {
  return QuizSubmission.find({ StudentId: studentId, QuizID: quizId }).sort({ createdAt: -1 });
};

// Decision 22 — submitted attempts for one placement (student, quiz, course, section),
// newest first. Used for attempt limits, cooldown, and counting score.
const findSubmissionsByPlacement = async (lmsId, studentId, quizId, courseId, sectionId) => {
  return QuizSubmission.find({
    LMS_ID: lmsId,
    StudentId: studentId,
    QuizID: quizId,
    course_id: courseId,
    section_id: sectionId,
    Status: 'submitted'
  }).sort({ 'End-time': -1, createdAt: -1 });
};

// Resume support — the existing unfinished attempt for a placement, if any. For
// standalone quizzes courseId/sectionId are null (matches null/missing fields).
const findInProgressSubmission = async (lmsId, studentId, quizId, courseId, sectionId) => {
  return QuizSubmission.findOne({
    LMS_ID: lmsId,
    StudentId: studentId,
    QuizID: quizId,
    course_id: courseId,
    section_id: sectionId,
    Status: 'in-progress'
  }).sort({ createdAt: -1 });
};

const countSubmittedAttempts = async (lmsId, studentId, quizId, courseId, sectionId) => {
  return QuizSubmission.countDocuments({
    LMS_ID: lmsId,
    StudentId: studentId,
    QuizID: quizId,
    course_id: courseId,
    section_id: sectionId,
    Status: 'submitted'
  });
};

// Admin grading surface — submitted submissions for an LMS, optionally filtered by
// quiz/course and to those with at least one pending essay.
const findSubmissionsForLms = async (lmsId, { quizId, courseId, pendingOnly } = {}) => {
  const query = { LMS_ID: lmsId, Status: 'submitted' };
  if (quizId) {
    query.QuizID = quizId;
  }
  if (courseId) {
    query.course_id = courseId;
  }
  if (pendingOnly) {
    query['question_answers.pending'] = true;
  }
  return QuizSubmission.find(query).sort({ 'End-time': -1, createdAt: -1 });
};

const deleteQuizSubmissionsByStudent = async (studentId) => {
  return QuizSubmission.deleteMany({ StudentId: studentId });
};

module.exports = QuizSubmission;
module.exports.QuizSubmission = QuizSubmission;
module.exports.createSubmission = createSubmission;
module.exports.findSubmissionById = findSubmissionById;
module.exports.findSubmissionsByStudentAndQuiz = findSubmissionsByStudentAndQuiz;
module.exports.findSubmissionsByPlacement = findSubmissionsByPlacement;
module.exports.findInProgressSubmission = findInProgressSubmission;
module.exports.countSubmittedAttempts = countSubmittedAttempts;
module.exports.findSubmissionsForLms = findSubmissionsForLms;
module.exports.deleteQuizSubmissionsByStudent = deleteQuizSubmissionsByStudent;
