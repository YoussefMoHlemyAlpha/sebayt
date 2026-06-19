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
    // Stable reference to the gateway used (Decision 40); GatewayType kept for display.
    PaymentGateway_ID: ObjectId,
    GatewayTransactionID: String,
    DateandTime: Date,
    Coupon_ID: ObjectId,
    DiscountApplied: Number,
    // ⚠️ SCHEMA DIVERGENCE (not in db_design) — refund support (Feature 1, Decision 9).
    // status: 'completed' is the normal sale row; 'refunded' marks an original row
    // that has been reversed; 'reversal' is the negative-amount row written by a refund.
    status: { type: String, default: 'completed' },
    refundedAt: Date,
    refundOf: ObjectId,
    refundReason: String
  },
  { timestamps: true }
);
studentTransactionSchema.index({ LMS_ID: 1 });
studentTransactionSchema.index({ LMS_ID: 1, Student_ID: 1 });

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

const findTransactionById = async (id) => {
  return StudentTransaction.findById(id);
};

const findTransactionsByStudent = async (lmsId, studentId) => {
  return StudentTransaction.find({ LMS_ID: lmsId, Student_ID: studentId }).sort({ DateandTime: -1 });
};

// Coupon redemption counts (Decision 16) — derived from completed transactions.
// One redemption = one order = one distinct GatewayTransactionID (a multi-item
// cart writes one row per item, all sharing the same GatewayTransactionID).
// Refunds flip status to 'refunded', so they are excluded — i.e. auto-released.
const countCouponRedemptions = async (lmsId, couponId) => {
  const ids = await StudentTransaction.distinct('GatewayTransactionID', {
    LMS_ID: lmsId,
    Coupon_ID: couponId,
    status: 'completed'
  });
  return ids.length;
};

const countStudentCouponRedemptions = async (lmsId, studentId, couponId) => {
  const ids = await StudentTransaction.distinct('GatewayTransactionID', {
    LMS_ID: lmsId,
    Student_ID: studentId,
    Coupon_ID: couponId,
    status: 'completed'
  });
  return ids.length;
};

// Mark an original sale row as refunded (status flip + audit fields).
const markTransactionRefunded = async (id, { reason } = {}) => {
  return StudentTransaction.findByIdAndUpdate(
    id,
    { status: 'refunded', refundedAt: new Date(), refundReason: reason || null },
    { new: true }
  );
};

// Write the negative-amount reversal row that mirrors a refunded sale.
const createReversalTransaction = async (originalTxn, { reason } = {}) => {
  return StudentTransaction.create({
    LMS_ID: originalTxn.LMS_ID,
    Student_ID: originalTxn.Student_ID,
    monetizationPlanID: originalTxn.monetizationPlanID,
    amountSpent: -Math.abs(originalTxn.amountSpent || 0),
    Currency: originalTxn.Currency,
    GatewayType: originalTxn.GatewayType,
    GatewayTransactionID: originalTxn.GatewayTransactionID,
    DateandTime: new Date(),
    Coupon_ID: originalTxn.Coupon_ID || null,
    DiscountApplied: 0,
    status: 'reversal',
    refundOf: originalTxn._id,
    refundReason: reason || null
  });
};

// Count transactions referencing any of the given monetization plans — used by
// the course delete-guard (Decision 19) to detect financial history.
const countTransactionsByPlans = async (lmsId, planIds) => {
  if (!planIds || planIds.length === 0) {
    return 0;
  }
  return StudentTransaction.countDocuments({
    LMS_ID: lmsId,
    monetizationPlanID: { $in: planIds }
  });
};

module.exports = {
  StudentTransaction,
  createStudentTransactions,
  findTransactionsByLms,
  findByGatewayTransactionId,
  findTransactionById,
  findTransactionsByStudent,
  markTransactionRefunded,
  createReversalTransaction,
  countCouponRedemptions,
  countStudentCouponRedemptions,
  countTransactionsByPlans
};
