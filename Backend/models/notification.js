const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;
const Mixed = Schema.Types.Mixed;

const notificationSchema = new Schema(
  {
    recipientAdminId: ObjectId,
    LMS_ID: ObjectId,
    type: {
      type: String,
      enum: ['invitation', 'invitation_accepted', 'invitation_declined', 'ownership_transfer', 'ownership_transfer_accepted', 'ownership_transfer_declined', 'member_removed', 'info', 'sale', 'refund', 'extension_request'],
      default: 'info'
    },
    title: String,
    message: String,
    data: Mixed,
    read: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

const Notification = mongoose.model('Notification', notificationSchema, 'notifications');

const createNotification = async (data) => {
  return Notification.create(data);
};

const findNotificationsForAdmin = async (adminId) => {
  return Notification.find({ recipientAdminId: adminId })
    .sort({ createdAt: -1 })
    .limit(50);
};

const markNotificationRead = async (id, adminId) => {
  return Notification.findOneAndUpdate(
    { _id: id, recipientAdminId: adminId },
    { read: true },
    { new: true }
  );
};

// When an invitation is answered, clear the actionable invitation notifications tied to it.
const markInvitationNotificationsRead = async (invitationId) => {
  return Notification.updateMany(
    { type: 'invitation', 'data.invitationId': invitationId },
    { read: true }
  );
};

const countUnread = async (adminId) => {
  return Notification.countDocuments({ recipientAdminId: adminId, read: false });
};

module.exports = {
  Notification,
  createNotification,
  findNotificationsForAdmin,
  markNotificationRead,
  markInvitationNotificationsRead,
  countUnread
};
