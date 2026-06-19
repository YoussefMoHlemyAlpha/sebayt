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
    pass_percentage: { type: Number, default: 0 },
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
  findQuizById,
  updateQuiz,
  deleteQuiz
};
