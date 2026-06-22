const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const quizSchema = new Schema(
  {
    LMS_ID: { type: ObjectId, required: true },
    name: { type: String, required: true },
    created_at: { type: Date, default: Date.now },
    total_points: { type: Number, default: 0 },
    time_limit: { type: Number },
    // Feature 4 (Decision 24) — null means "unset"; the learning service applies a
    // platform default (50%) so an un-set pass mark isn't a silent always-pass gate.
    pass_percentage: { type: Number, default: null },
    // Feature 4 (Decision 22) — attempt policy. max_attempts null = unlimited.
    max_attempts: { type: Number, default: 1 },
    scoring_mode: { type: String, enum: ['best', 'last'], default: 'best' },
    cooldown_minutes: { type: Number, default: 0 },
    // When true, any signed-in student of the LMS can take this quiz directly
    // from their Quizzes page, outside any course (free/practice-style).
    standalone_enabled: { type: Boolean, default: false },
    questions: [{ type: ObjectId, ref: 'Question' }]
  },
  { timestamps: true }
);

const Quiz = mongoose.model('Quiz', quizSchema, 'quizzes');

const createQuiz = async (data) => {
  return Quiz.create(data);
};

const findQuizzesByLMS = async (lmsId) => {
  return Quiz.find({ LMS_ID: lmsId }).sort({ created_at: -1 });
};

const findStandaloneQuizzesByLMS = async (lmsId) => {
  return Quiz.find({ LMS_ID: lmsId, standalone_enabled: true }).sort({ created_at: -1 }).populate({
    path: 'questions',
    populate: { path: 'LearningOutcomeId', select: 'name' }
  });
};

const findQuizById = async (lmsId, quizId) => {
  return Quiz.findOne({ _id: quizId, LMS_ID: lmsId }).populate({
    path: 'questions',
    populate: { path: 'LearningOutcomeId', select: 'name' }
  });
};

const updateQuiz = async (lmsId, quizId, data) => {
  return Quiz.findOneAndUpdate({ _id: quizId, LMS_ID: lmsId }, data, {
    new: true,
    runValidators: true
  }).populate({
    path: 'questions',
    populate: { path: 'LearningOutcomeId', select: 'name' }
  });
};

const deleteQuiz = async (lmsId, quizId) => {
  return Quiz.findOneAndDelete({ _id: quizId, LMS_ID: lmsId });
};

module.exports = {
  Quiz,
  createQuiz,
  findQuizzesByLMS,
  findStandaloneQuizzesByLMS,
  findQuizById,
  updateQuiz,
  deleteQuiz
};
