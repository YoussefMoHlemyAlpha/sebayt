const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const defaultPolicySchema = new Schema(
  {
    type: String,
    duration_days: Number,
    fixed_end_date: Date,
    allow_extension_request: { type: Boolean, default: false }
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
    default_policy: defaultPolicySchema,
    // Plan display label, optional (e.g. "Lifetime", "30-day access").
    name: String,
    // ⚠️ SCHEMA DIVERGENCE (not in db_design) — plans are archived, never hard-deleted
    // (Feature 1 / Decision 12). Archived plans are hidden from the storefront and
    // rejected at checkout, but retained for transaction/enrollment history.
    archived: { type: Boolean, default: false }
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

// Active (non-archived) plans for an LMS — used by the storefront catalog.
const findActiveMonetizationPlansByLms = async (lmsId) => {
  return MonetizationPlan.find({ LMS_ID: lmsId, archived: { $ne: true } }).sort({ price: 1 });
};

// Active plans attached to a specific asset (storefront buy box / plan selector).
const findMonetizationPlansByAsset = async (lmsId, assetType, assetId) => {
  const query = { LMS_ID: lmsId, asset_type: assetType, archived: { $ne: true } };
  if (assetType === 'Platform') {
    query.asset_id = null;
  } else {
    query.asset_id = assetId;
  }
  return MonetizationPlan.find(query).sort({ price: 1 });
};

// Active plans of a given asset type across the LMS (e.g. all Platform plans).
const findActivePlansByAssetType = async (lmsId, assetType) => {
  return MonetizationPlan.find({ LMS_ID: lmsId, asset_type: assetType, archived: { $ne: true } }).sort({ price: 1 });
};

const updateMonetizationPlanById = async (id, data) => {
  return MonetizationPlan.findByIdAndUpdate(id, data, { new: true, runValidators: true });
};

// ALL plans (including archived) targeting an asset — for the course delete-guard
// and cascade cleanup, which must account for every plan ever attached.
const findAllPlansByAsset = async (lmsId, assetType, assetId) => {
  return MonetizationPlan.find({ LMS_ID: lmsId, asset_type: assetType, asset_id: assetId });
};

const deletePlansByAsset = async (lmsId, assetType, assetId) => {
  return MonetizationPlan.deleteMany({ LMS_ID: lmsId, asset_type: assetType, asset_id: assetId });
};

module.exports = {
  MonetizationPlan,
  createMonetizationPlan,
  findMonetizationPlansByLms,
  findMonetizationPlanById,
  findMonetizationPlansByIds,
  findActiveMonetizationPlansByLms,
  findMonetizationPlansByAsset,
  findActivePlansByAssetType,
  findAllPlansByAsset,
  deletePlansByAsset,
  updateMonetizationPlanById
};
