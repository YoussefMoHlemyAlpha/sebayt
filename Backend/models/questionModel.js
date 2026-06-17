const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;
const Mixed = Schema.Types.Mixed;

const QUESTION_TYPES = ['MCQ', 'Essay'];

const questionSchema = new Schema(
  {
    LMS_ID: { type: ObjectId, required: true },
    questionText: { type: String, required: true },
    QuestionImage: { type: String },
    questionType: { type: String, enum: QUESTION_TYPES, required: true },
    points: { type: Number, required: true },
    LearningOutcomeId: { type: ObjectId, ref: 'LearningOutcome' },
    Options: [{ type: String }],
    correctAnswer: { type: Mixed },
    GradingRubric: { type: String }
  },
  { timestamps: true }
);

const Question = mongoose.model('Question', questionSchema, 'questions');

const createQuestion = async (data) => {
  return Question.create(data);
};

const findQuestionsByLMS = async (lmsId) => {
  return Question.find({ LMS_ID: lmsId })
    .populate('LearningOutcomeId', 'name')
    .sort({ createdAt: -1 });
};

const findQuestionsByIds = async (lmsId, questionIds) => {
  return Question.find({ LMS_ID: lmsId, _id: { $in: questionIds } });
};

const findQuestionById = async (lmsId, questionId) => {
  return Question.findOne({ _id: questionId, LMS_ID: lmsId }).populate(
    'LearningOutcomeId',
    'name'
  );
};

const updateQuestion = async (lmsId, questionId, data) => {
  return Question.findOneAndUpdate({ _id: questionId, LMS_ID: lmsId }, data, {
    new: true,
    runValidators: true
  }).populate('LearningOutcomeId', 'name');
};

const deleteQuestion = async (lmsId, questionId) => {
  return Question.findOneAndDelete({ _id: questionId, LMS_ID: lmsId });
};

module.exports = {
  Question,
  QUESTION_TYPES,
  createQuestion,
  findQuestionsByLMS,
  findQuestionsByIds,
  findQuestionById,
  updateQuestion,
  deleteQuestion
};
