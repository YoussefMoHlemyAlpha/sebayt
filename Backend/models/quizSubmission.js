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
    // Essay answers cannot be auto-graded yet; flagged for later (AI/manual) grading.
    pending: { type: Boolean, default: false }
  },
  { _id: false }
);

const quizSubmissionSchema = new Schema(
  {
    LMS_ID: ObjectId,
    QuizID: ObjectId,
    StudentId: ObjectId,
    course_id: ObjectId,
    section_index: Number,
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

const deleteQuizSubmissionsByStudent = async (studentId) => {
  return QuizSubmission.deleteMany({ StudentId: studentId });
};

module.exports = QuizSubmission;
module.exports.QuizSubmission = QuizSubmission;
module.exports.createSubmission = createSubmission;
module.exports.findSubmissionById = findSubmissionById;
module.exports.findSubmissionsByStudentAndQuiz = findSubmissionsByStudentAndQuiz;
module.exports.deleteQuizSubmissionsByStudent = deleteQuizSubmissionsByStudent;
