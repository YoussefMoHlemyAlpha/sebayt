const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const couponSchema = new Schema(
  {
    coupon_name: String,
    coupon_type: String,
    discount_Value: Number,
    Monetization_plans_IDs: [ObjectId],
    Minimum_Activation: Number
  },
  { timestamps: true }
);

module.exports = mongoose.model('Coupon', couponSchema, 'coupons');
