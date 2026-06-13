const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;
const Mixed = Schema.Types.Mixed;

const questionAnswerSchema = new Schema(
  {
    question_id: ObjectId,
    answer: Mixed,
    IsCorrect: Boolean,
    Score: Number
  },
  { _id: false }
);

const quizSubmissionSchema = new Schema(
  {
    QuizID: ObjectId,
    StudentId: ObjectId,
    Status: String,
    'Start-time': Date,
    'End-time': Date,
    totalScore: Number,
    question_answers: [questionAnswerSchema]
  },
  { timestamps: true }
);

module.exports = mongoose.model('QuizSubmission', quizSubmissionSchema, 'quiz_submissions');
