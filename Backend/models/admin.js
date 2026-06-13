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

module.exports = {
  Admin,
  createAdmin,
  findAdminByEmail,
  findAdminByPhone,
  findAdminById,
  addMembership,
  findAdminsByLms
};
