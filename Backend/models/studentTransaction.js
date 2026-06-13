const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const studentTransactionSchema = new Schema(
  {
    LMS_ID: ObjectId,
    Student_ID: ObjectId,
    monetizationPlanID: ObjectId,
    amountSpent: Number,
    Currency: String,
    GatewayType: String,
    GatewayTransactionID: String,
    DateandTime: Date
  },
  { timestamps: true }
);

module.exports = mongoose.model('StudentTransaction', studentTransactionSchema, 'student_transactions');
