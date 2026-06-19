const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const lmsRoleSchema = new Schema(
  {
    Role_ID: ObjectId,
    LMS_ID: ObjectId,
    Role_Name: String,
    Permissions: [String]
  },
  { timestamps: true }
);

const LmsRole = mongoose.model('LmsRole', lmsRoleSchema, 'lms_roles');

const createRole = async (data) => {
  const roleId = new mongoose.Types.ObjectId();

  return LmsRole.create({
    _id: roleId,
    Role_ID: roleId,
    ...data
  });
};

const findRolesByLms = async (lmsId) => {
  return LmsRole.find({ LMS_ID: lmsId }).sort({ createdAt: 1 });
};

const findRoleById = async (roleId) => {
  return LmsRole.findOne({ Role_ID: roleId });
};

const updateRole = async (roleId, data) => {
  return LmsRole.findOneAndUpdate({ Role_ID: roleId }, data, { new: true });
};

const deleteRole = async (roleId) => {
  return LmsRole.findOneAndDelete({ Role_ID: roleId });
};

module.exports = {
  LmsRole,
  createRole,
  findRolesByLms,
  findRoleById,
  updateRole,
  deleteRole
};
