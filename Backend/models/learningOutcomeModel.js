const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const learningOutcomeSchema = new Schema(
  {
    LMS_ID: { type: ObjectId, required: true },
    name: { type: String, required: true },
    description: { type: String }
  },
  { timestamps: true }
);

const LearningOutcome = mongoose.model('LearningOutcome', learningOutcomeSchema, 'learning_outcomes');

const createLearningOutcome = async (data) => {
  return LearningOutcome.create(data);
};

const findLearningOutcomesByLMS = async (lmsId) => {
  return LearningOutcome.find({ LMS_ID: lmsId }).sort({ name: 1 });
};

const findLearningOutcomeById = async (lmsId, outcomeId) => {
  return LearningOutcome.findOne({ _id: outcomeId, LMS_ID: lmsId });
};

const updateLearningOutcome = async (lmsId, outcomeId, data) => {
  return LearningOutcome.findOneAndUpdate({ _id: outcomeId, LMS_ID: lmsId }, data, {
    new: true,
    runValidators: true
  });
};

const deleteLearningOutcome = async (lmsId, outcomeId) => {
  return LearningOutcome.findOneAndDelete({ _id: outcomeId, LMS_ID: lmsId });
};

module.exports = {
  LearningOutcome,
  createLearningOutcome,
  findLearningOutcomesByLMS,
  findLearningOutcomeById,
  updateLearningOutcome,
  deleteLearningOutcome
};
