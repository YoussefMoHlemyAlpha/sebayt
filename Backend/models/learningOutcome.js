const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const learningOutcomeSchema = new Schema(
  {
    outcomeId: ObjectId,
    name: String,
    description: String
  },
  { timestamps: true }
);

module.exports = mongoose.model('LearningOutcome', learningOutcomeSchema, 'learning_outcomes');
