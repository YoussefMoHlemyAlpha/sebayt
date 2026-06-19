const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;
const Mixed = Schema.Types.Mixed;

// Feature 9 (Decisions 41–43) — audience-aware, channel-ready notifications.
// One document targets exactly one recipient: an admin (audience 'admin',
// recipientAdminId set) OR a student (audience 'student', recipientStudentId
// set). `channel` leaves room for email (deferred) without a reshape.
const NOTIFICATION_TYPES = [
  // admin-facing
  'invitation',
  'invitation_accepted',
  'invitation_declined',
  'ownership_transfer',
  'ownership_transfer_accepted',
  'ownership_transfer_declined',
  'member_removed',
  'role_changed',
  'sale',
  'extension_request',
  // student-facing
  'receipt',
  'refund',
  'payment_failed',
  'access_expiring',
  'access_expired',
  'extension_reviewed',
  'manual_enrollment',
  'essay_graded',
  'score_overridden',
  'certificate_issued',
  'certificate_revoked',
  // generic
  'info'
];

const notificationSchema = new Schema(
  {
    audience: { type: String, enum: ['admin', 'student'], default: 'admin' },
    recipientAdminId: ObjectId,
    recipientStudentId: ObjectId,
    LMS_ID: ObjectId,
    channel: { type: String, enum: ['in_app', 'email'], default: 'in_app' },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      default: 'info'
    },
    title: String,
    message: String,
    data: Mixed,
    read: {
      type: Boolean,
      default: false
    },
    readAt: Date
  },
  { timestamps: true }
);

notificationSchema.index({ recipientAdminId: 1, createdAt: -1 });
notificationSchema.index({ recipientStudentId: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', notificationSchema, 'notifications');

const createNotification = async (data) => {
  return Notification.create(data);
};

// ── Admin reads ──
const findNotificationsForAdmin = async (adminId) => {
  return Notification.find({ recipientAdminId: adminId })
    .sort({ createdAt: -1 })
    .limit(50);
};

const markNotificationRead = async (id, adminId) => {
  return Notification.findOneAndUpdate(
    { _id: id, recipientAdminId: adminId },
    { read: true, readAt: new Date() },
    { new: true }
  );
};

const markAllReadAdmin = async (adminId) => {
  return Notification.updateMany(
    { recipientAdminId: adminId, read: false },
    { read: true, readAt: new Date() }
  );
};

const dismissNotificationAdmin = async (id, adminId) => {
  return Notification.findOneAndDelete({ _id: id, recipientAdminId: adminId });
};

const countUnread = async (adminId) => {
  return Notification.countDocuments({ recipientAdminId: adminId, read: false });
};

// When an invitation is answered, clear the actionable invitation notifications tied to it.
const markInvitationNotificationsRead = async (invitationId) => {
  return Notification.updateMany(
    { type: 'invitation', 'data.invitationId': invitationId },
    { read: true, readAt: new Date() }
  );
};

// ── Student reads ──
const findNotificationsForStudent = async (studentId, lmsId) => {
  return Notification.find({ recipientStudentId: studentId, LMS_ID: lmsId })
    .sort({ createdAt: -1 })
    .limit(50);
};

const markNotificationReadStudent = async (id, studentId) => {
  return Notification.findOneAndUpdate(
    { _id: id, recipientStudentId: studentId },
    { read: true, readAt: new Date() },
    { new: true }
  );
};

const markAllReadStudent = async (studentId, lmsId) => {
  return Notification.updateMany(
    { recipientStudentId: studentId, LMS_ID: lmsId, read: false },
    { read: true, readAt: new Date() }
  );
};

const dismissNotificationStudent = async (id, studentId) => {
  return Notification.findOneAndDelete({ _id: id, recipientStudentId: studentId });
};

const countUnreadStudent = async (studentId, lmsId) => {
  return Notification.countDocuments({ recipientStudentId: studentId, LMS_ID: lmsId, read: false });
};

// Dedupe helper for the access-expiry job (Decision 42 edge — one nudge per state).
const studentNotificationExists = async (studentId, type, enrollmentId) => {
  const count = await Notification.countDocuments({
    recipientStudentId: studentId,
    type,
    'data.enrollmentId': String(enrollmentId)
  });
  return count > 0;
};

module.exports = {
  Notification,
  NOTIFICATION_TYPES,
  createNotification,
  findNotificationsForAdmin,
  markNotificationRead,
  markAllReadAdmin,
  dismissNotificationAdmin,
  countUnread,
  markInvitationNotificationsRead,
  findNotificationsForStudent,
  markNotificationReadStudent,
  markAllReadStudent,
  dismissNotificationStudent,
  countUnreadStudent,
  studentNotificationExists
};
