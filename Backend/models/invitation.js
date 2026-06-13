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
    invitedAdminId: ObjectId,
    invitedByAdminId: ObjectId,
    Role_ID: ObjectId,
    Account_type: {
      type: String,
      default: 'member'
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined'],
      default: 'pending'
    },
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

module.exports = {
  Invitation,
  createInvitation,
  findInvitationById,
  findInvitationsForAdmin,
  findInvitationsByLms,
  findPendingInviteByContact,
  updateInvitationStatus
};
