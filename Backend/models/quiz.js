const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const quizSchema = new Schema(
  {
    quiz_Id: ObjectId,
    name: String,
    created_at: Date,
    total_points: Number,
    questions: [ObjectId],
    time_limit: Number
  },
  { timestamps: true }
);

module.exports = mongoose.model('Quiz', quizSchema, 'quizzes');
