const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const invitationSchema = new Schema(
  {
    LMS_ID: ObjectId,
    invitedEmail: {
      type: String,
      trim: true,
      lowercase: true
    },
    invitedPhone: {
      type: String,
      trim: true
    },
    // Null until the invited person has a SEBAYT account (Decision 32 pending).
    invitedAdminId: ObjectId,
    invitedByAdminId: ObjectId,
    Role_ID: ObjectId,
    Account_type: {
      type: String,
      default: 'member'
    },
    // 'membership' = join the team; 'ownership_transfer' = become owner (Decision 30).
    type: {
      type: String,
      enum: ['membership', 'ownership_transfer'],
      default: 'membership'
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined', 'revoked', 'expired'],
      default: 'pending'
    },
    expires_at: Date,
    respondedAt: Date
  },
  { timestamps: true }
);

const Invitation = mongoose.model('Invitation', invitationSchema, 'invitations');

const createInvitation = async (data) => {
  return Invitation.create(data);
};

const findInvitationById = async (id) => {
  return Invitation.findById(id);
};

const findInvitationsForAdmin = async (adminId) => {
  return Invitation.find({ invitedAdminId: adminId }).sort({ createdAt: -1 });
};

const findInvitationsByLms = async (lmsId) => {
  return Invitation.find({ LMS_ID: lmsId }).sort({ createdAt: -1 });
};

// Match a pending invite by whichever contact identifier is supplied.
const findPendingInviteByContact = async (lmsId, { email, phone }) => {
  const query = { LMS_ID: lmsId, status: 'pending' };

  if (email) {
    query.invitedEmail = String(email).toLowerCase().trim();
  } else if (phone) {
    query.invitedPhone = String(phone).trim();
  } else {
    return null;
  }

  return Invitation.findOne(query);
};

const updateInvitationStatus = async (id, status) => {
  return Invitation.findByIdAndUpdate(
    id,
    { status, respondedAt: new Date() },
    { new: true }
  );
};

const updateInvitation = async (id, patch) => {
  return Invitation.findByIdAndUpdate(id, patch, { new: true });
};

// Pending membership invites matching a contact across all LMSs — used to
// resolve invites when the invited person signs up (Decision 32).
const findPendingInvitesByContact = async ({ email, phone }) => {
  const or = [];
  if (email) {
    or.push({ invitedEmail: String(email).toLowerCase().trim() });
  }
  if (phone) {
    or.push({ invitedPhone: String(phone).trim() });
  }
  if (!or.length) {
    return [];
  }

  return Invitation.find({ status: 'pending', type: 'membership', $or: or });
};

// Bind a freshly-created account to its pending invites.
const attachInviteeAccount = async (invitationIds, adminId) => {
  return Invitation.updateMany(
    { _id: { $in: invitationIds } },
    { $set: { invitedAdminId: adminId } }
  );
};

// Count active (pending) invites referencing a role — part of the delete guard.
const countActiveInvitesUsingRole = async (lmsId, roleId) => {
  return Invitation.countDocuments({ LMS_ID: lmsId, Role_ID: roleId, status: 'pending' });
};

const findPendingTransferForLms = async (lmsId) => {
  return Invitation.findOne({ LMS_ID: lmsId, type: 'ownership_transfer', status: 'pending' });
};

module.exports = {
  Invitation,
  createInvitation,
  findInvitationById,
  findInvitationsForAdmin,
  findInvitationsByLms,
  findPendingInviteByContact,
  updateInvitationStatus,
  updateInvitation,
  findPendingInvitesByContact,
  attachInviteeAccount,
  countActiveInvitesUsingRole,
  findPendingTransferForLms
};
