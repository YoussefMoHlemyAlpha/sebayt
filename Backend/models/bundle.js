const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const bundleSchema = new Schema(
  {
    LMS_ID: ObjectId,
    Bundle_ID: ObjectId,
    Bundle_name: String,
    Courses: [ObjectId]
  },
  { timestamps: true }
);

const Bundle = mongoose.model('Bundle', bundleSchema, 'bundles');

const createBundle = async (data) => {
  return Bundle.create(data);
};

const findBundlesByLMS = async (lmsId) => {
  return Bundle.find({ LMS_ID: lmsId }).sort({ createdAt: -1 });
};

const findBundleById = async (lmsId, bundleId) => {
  return Bundle.findOne({ _id: bundleId, LMS_ID: lmsId });
};

const findBundlesByIds = async (lmsId, bundleIds) => {
  return Bundle.find({ _id: { $in: bundleIds }, LMS_ID: lmsId });
};

const updateBundle = async (lmsId, bundleId, data) => {
  return Bundle.findOneAndUpdate({ _id: bundleId, LMS_ID: lmsId }, data, {
    new: true,
    runValidators: true
  });
};

const deleteBundle = async (lmsId, bundleId) => {
  return Bundle.findOneAndDelete({ _id: bundleId, LMS_ID: lmsId });
};

// Default export remains the model (existing callers do `getBundle().findById`);
// CRUD helpers are attached as properties for the new bundle service.
module.exports = Bundle;
module.exports.Bundle = Bundle;
module.exports.createBundle = createBundle;
module.exports.findBundlesByLMS = findBundlesByLMS;
module.exports.findBundleById = findBundleById;
module.exports.findBundlesByIds = findBundlesByIds;
module.exports.updateBundle = updateBundle;
module.exports.deleteBundle = deleteBundle;
