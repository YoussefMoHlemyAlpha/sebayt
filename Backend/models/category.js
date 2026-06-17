const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const categorySchema = new Schema(
  {
    LMS_ID: { type: ObjectId, required: true },
    Category_Name: { type: String, required: true },
    Photo: { type: String }
  },
  { timestamps: true }
);

categorySchema.index({ LMS_ID: 1, Category_Name: 1 }, { unique: true });

const Category = mongoose.model('Category', categorySchema, 'categories');

const createCategory = async (data) => {
  return Category.create(data);
};

const findCategoriesByLMS = async (lmsId) => {
  return Category.find({ LMS_ID: lmsId }).sort({ Category_Name: 1 });
};

const findCategoryById = async (lmsId, categoryId) => {
  return Category.findOne({ _id: categoryId, LMS_ID: lmsId });
};

const findCategoryByName = async (lmsId, categoryName, excludeId) => {
  const query = {
    LMS_ID: lmsId,
    Category_Name: categoryName
  };

  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  return Category.findOne(query);
};

const updateCategory = async (lmsId, categoryId, data) => {
  return Category.findOneAndUpdate({ _id: categoryId, LMS_ID: lmsId }, data, {
    new: true,
    runValidators: true
  });
};

const deleteCategory = async (lmsId, categoryId) => {
  return Category.findOneAndDelete({ _id: categoryId, LMS_ID: lmsId });
};

module.exports = {
  Category,
  createCategory,
  findCategoriesByLMS,
  findCategoryById,
  findCategoryByName,
  updateCategory,
  deleteCategory
};
