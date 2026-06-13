const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const defaultPolicySchema = new Schema(
  {
    type: String,
    duration_days: Number,
    fixed_end_date: Date,
    allow_extension_request: Boolean
  },
  { _id: false }
);

const monetizationPlanSchema = new Schema(
  {
    LMS_ID: ObjectId,
    asset_type: String,
    asset_id: ObjectId,
    monetization_type: String,
    price: Number,
    default_policy: defaultPolicySchema
  },
  { timestamps: true }
);

module.exports = mongoose.model('MonetizationPlan', monetizationPlanSchema, 'monetization_plans');
