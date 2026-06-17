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
    DateandTime: Date,
    Coupon_ID: ObjectId,
    DiscountApplied: Number,
  },
  { timestamps: true }
);
studentTransactionSchema.index({ LMS_ID: 1 });

const StudentTransaction = mongoose.model('StudentTransaction', studentTransactionSchema, 'student_transactions');

const createStudentTransactions = async (docs) => {
  return StudentTransaction.insertMany(docs);
};

const findTransactionsByLms = async (lmsId, { page = 1, limit = 50 } = {}) => {
  const skip = (page - 1) * limit;
  const [transactions, total] = await Promise.all([
    StudentTransaction.find({ LMS_ID: lmsId })
      .sort({ DateandTime: -1 })
      .skip(skip)
      .limit(limit),
    StudentTransaction.countDocuments({ LMS_ID: lmsId })
  ]);
  return { transactions, total, page, limit };
};

const findByGatewayTransactionId = async (gatewayTransactionId) => {
  return StudentTransaction.find({ GatewayTransactionID: gatewayTransactionId });
};

module.exports = {
  StudentTransaction,
  createStudentTransactions,
  findTransactionsByLms,
  findByGatewayTransactionId
};
