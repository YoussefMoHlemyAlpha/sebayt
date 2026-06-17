const createError = require('http-errors');
const mongoose = require('mongoose');
const {
  createCategory,
  findCategoriesByLMS,
  findCategoryById,
  findCategoryByName,
  updateCategory,
  deleteCategory
} = require('../models/category');
const { getMembershipContext, requirePermission } = require('./accessService');

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

const serializeCategory = (category) => {
  if (!category) {
    return null;
  }

  return {
    id: category._id,
    lmsId: category.LMS_ID,
    categoryName: category.Category_Name,
    photo: category.Photo || ''
  };
};

const buildCategoryPayload = (payload) => {
  const categoryName = String((payload && payload.categoryName) || '').trim();

  if (!categoryName) {
    throw createError(400, 'Category name is required');
  }

  return {
    Category_Name: categoryName,
    Photo: payload.photo || ''
  };
};

const listCategories = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await getMembershipContext(adminId, lmsId);
  const categories = await findCategoriesByLMS(lmsId);

  return categories.map(serializeCategory);
};

const getCategory = async (adminId, lmsId, categoryId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(categoryId, 'Category id');
  await getMembershipContext(adminId, lmsId);

  const category = await findCategoryById(lmsId, categoryId);

  if (!category) {
    throw createError(404, 'Category was not found');
  }

  return serializeCategory(category);
};

const createCategoryForLms = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_courses');

  const categoryData = buildCategoryPayload(payload);
  const existing = await findCategoryByName(lmsId, categoryData.Category_Name);

  if (existing) {
    throw createError(409, 'A category with this name already exists in this LMS');
  }

  const category = await createCategory({
    LMS_ID: lmsId,
    ...categoryData
  });

  return serializeCategory(category);
};

const updateCategoryForLms = async (adminId, lmsId, categoryId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(categoryId, 'Category id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const existing = await findCategoryById(lmsId, categoryId);

  if (!existing) {
    throw createError(404, 'Category was not found');
  }

  const categoryData = buildCategoryPayload(payload);
  const duplicate = await findCategoryByName(lmsId, categoryData.Category_Name, categoryId);

  if (duplicate) {
    throw createError(409, 'A category with this name already exists in this LMS');
  }

  const updated = await updateCategory(lmsId, categoryId, categoryData);

  return serializeCategory(updated);
};

const deleteCategoryForLms = async (adminId, lmsId, categoryId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(categoryId, 'Category id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const deleted = await deleteCategory(lmsId, categoryId);

  if (!deleted) {
    throw createError(404, 'Category was not found');
  }

  return { id: deleted._id };
};

module.exports = {
  listCategories,
  getCategory,
  createCategoryForLms,
  updateCategoryForLms,
  deleteCategoryForLms
};
