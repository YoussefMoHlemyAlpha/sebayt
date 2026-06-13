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

module.exports = mongoose.model('Bundle', bundleSchema, 'bundles');
