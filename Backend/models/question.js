const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;
const Mixed = Schema.Types.Mixed;

const questionSchema = new Schema(
  {
    LMS_ID: ObjectId,
    questionId: ObjectId,
    questionText: String,
    QuestionImage: String,
    questionType: String,
    points: Number,
    LearningOutcomeId: ObjectId,
    Options: [String],
    correctAnswer: Mixed,
    GradingRubric: String
  },
  { timestamps: true }
);

module.exports = mongoose.model('Question', questionSchema, 'questions');
