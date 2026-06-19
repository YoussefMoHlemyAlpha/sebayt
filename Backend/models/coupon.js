const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const couponSchema = new Schema(
  {
    LMS_ID: ObjectId,
    coupon_name: String,
    coupon_type: String,
    discount_Value: Number,
    Monetization_plans_IDs: [ObjectId],
    Minimum_Activation: Number,
    // Decision 16 — redemption controls (all optional; null/absent = unlimited/open).
    usageLimit: Number, // total redemptions across all students
    perStudentLimit: Number, // redemptions allowed per student
    validFrom: Date,
    validUntil: Date
  },
  { timestamps: true }
);

couponSchema.index({ LMS_ID: 1 });

const Coupon = mongoose.model('Coupon', couponSchema, 'coupons');

const createCoupon = async (data) => {
  return Coupon.create(data);
};

const findCouponsByLms = async (lmsId) => {
  return Coupon.find({ LMS_ID: lmsId }).sort({ createdAt: -1 });
};

const findCouponById = async (id) => {
  return Coupon.findById(id);
};

const findCouponByName = async (lmsId, couponName) => {
  return Coupon.findOne({ LMS_ID: lmsId, coupon_name: couponName });
};

const updateCoupon = async (lmsId, couponId, data) => {
  return Coupon.findOneAndUpdate({ _id: couponId, LMS_ID: lmsId }, data, {
    new: true,
    runValidators: true
  });
};

const deleteCoupon = async (lmsId, couponId) => {
  return Coupon.findOneAndDelete({ _id: couponId, LMS_ID: lmsId });
};

module.exports = {
  Coupon,
  createCoupon,
  findCouponsByLms,
  findCouponById,
  findCouponByName,
  updateCoupon,
  deleteCoupon
};
