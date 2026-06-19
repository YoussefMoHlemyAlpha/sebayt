const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const membershipSchema = new Schema(
  {
    LMS_ID: ObjectId,
    Account_type: String,
    Role_ID: ObjectId
  },
  { _id: false }
);

const adminSchema = new Schema(
  {
    Name: {
      type: String,
      trim: true,
      required: true
    },
    Phone: {
      type: String,
      trim: true
    },
    Email: {
      type: String,
      trim: true,
      lowercase: true,
      required: true,
      unique: true
    },
    Password: {
      type: String,
      required: true,
      select: false
    },
    Membership: [membershipSchema]
  },
  { timestamps: true }
);

const Admin = mongoose.model('Admin', adminSchema, 'admins');

const createAdmin = async (data) => {
  return Admin.create(data);
};

const findAdminByEmail = async (email) => {
  return Admin.findOne({ Email: email.toLowerCase().trim() }).select('+Password');
};

const findAdminById = async (id) => {
  return Admin.findById(id);
};

const findAdminByPhone = async (phone) => {
  return Admin.findOne({ Phone: String(phone || '').trim() });
};

const addMembership = async (adminId, membership) => {
  return Admin.findByIdAndUpdate(
    adminId,
    { $push: { Membership: membership } },
    { new: true }
  );
};

const findAdminsByLms = async (lmsId) => {
  return Admin.find({ 'Membership.LMS_ID': lmsId });
};

// Update the matching membership entry's Account_type/Role_ID in place.
// `patch` may set Role_ID to null to clear it (owner has no role).
const updateMembership = async (adminId, lmsId, patch) => {
  const set = {};
  if (Object.prototype.hasOwnProperty.call(patch, 'Account_type')) {
    set['Membership.$[m].Account_type'] = patch.Account_type;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'Role_ID')) {
    set['Membership.$[m].Role_ID'] = patch.Role_ID || null;
  }

  return Admin.findByIdAndUpdate(
    adminId,
    { $set: set },
    {
      new: true,
      arrayFilters: [{ 'm.LMS_ID': lmsId }]
    }
  );
};

const removeMembership = async (adminId, lmsId) => {
  return Admin.findByIdAndUpdate(
    adminId,
    { $pull: { Membership: { LMS_ID: lmsId } } },
    { new: true }
  );
};

// Count distinct admins who own this LMS — used for last-owner protection.
const countOwnersOfLms = async (lmsId) => {
  return Admin.countDocuments({
    Membership: { $elemMatch: { LMS_ID: lmsId, Account_type: 'owner' } }
  });
};

// Count members of an LMS currently assigned a given role (role-delete guard).
const countMembersWithRole = async (lmsId, roleId) => {
  return Admin.countDocuments({
    Membership: { $elemMatch: { LMS_ID: lmsId, Role_ID: roleId } }
  });
};

module.exports = {
  Admin,
  createAdmin,
  findAdminByEmail,
  findAdminByPhone,
  findAdminById,
  addMembership,
  findAdminsByLms,
  updateMembership,
  removeMembership,
  countOwnersOfLms,
  countMembersWithRole
};
