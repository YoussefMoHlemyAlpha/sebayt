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
monetizationPlanSchema.index({ LMS_ID: 1 });

const MonetizationPlan = mongoose.model('MonetizationPlan', monetizationPlanSchema, 'monetization_plans');

const createMonetizationPlan = async (data) => {
  return MonetizationPlan.create(data);
};

const findMonetizationPlansByLms = async (lmsId) => {
  return MonetizationPlan.find({ LMS_ID: lmsId }).sort({ createdAt: -1 });
};

const findMonetizationPlanById = async (id) => {
  return MonetizationPlan.findById(id);
};

const findMonetizationPlansByIds = async (ids) => {
  return MonetizationPlan.find({ _id: { $in: ids } });
};

module.exports = {
  MonetizationPlan,
  createMonetizationPlan,
  findMonetizationPlansByLms,
  findMonetizationPlanById,
  findMonetizationPlansByIds
};
