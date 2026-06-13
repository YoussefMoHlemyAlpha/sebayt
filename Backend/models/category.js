const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const categorySchema = new Schema(
  {
    LMS_ID: ObjectId,
    Category_Name: String,
    Photo: String,
    CategoryID: ObjectId
  },
  { timestamps: true }
);

module.exports = mongoose.model('Category', categorySchema, 'categories');
