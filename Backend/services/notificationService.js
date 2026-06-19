const createError = require('http-errors');
const {
  createNotification,
  findNotificationsForAdmin,
  markNotificationRead,
  markAllReadAdmin,
  dismissNotificationAdmin,
  countUnread,
  findNotificationsForStudent,
  markNotificationReadStudent,
  markAllReadStudent,
  dismissNotificationStudent,
  countUnreadStudent
} = require('../models/notification');
const { findAdminsByLms } = require('../models/admin');

const serializeNotification = (notification) => {
  const data = notification.data || {};
  return {
    id: notification._id,
    audience: notification.audience || 'admin',
    lmsId: notification.LMS_ID,
    channel: notification.channel || 'in_app',
    type: notification.type,
    title: notification.title,
    message: notification.message,
    data,
    link: data.link || null,
    read: notification.read,
    readAt: notification.readAt || null,
    createdAt: notification.createdAt
  };
};

// ── Emitters ──

// Raise a notification into a single admin's inbox.
const notify = async ({ recipientAdminId, lmsId, type, title, message, data }) => {
  return createNotification({
    audience: 'admin',
    recipientAdminId,
    LMS_ID: lmsId,
    type,
    title,
    message,
    data: data || {}
  });
};

// Fan a notification out to every admin of an LMS. Best-effort: a notification
// failure must never roll back the action that triggered it (Decision 41/42).
const notifyAdmins = async (lmsId, { type, title, message, data }) => {
  try {
    const admins = await findAdminsByLms(lmsId);
    await Promise.all(
      admins.map((admin) =>
        notify({ recipientAdminId: admin._id, lmsId, type, title, message, data })
      )
    );
  } catch {
    // swallow — notifications are non-critical
  }
};

// Raise a notification into a single student's inbox.
const notifyStudent = async ({ recipientStudentId, lmsId, type, title, message, data }) => {
  return createNotification({
    audience: 'student',
    recipientStudentId,
    LMS_ID: lmsId,
    type,
    title,
    message,
    data: data || {}
  });
};

// Best-effort student emit — wraps notifyStudent so a callsite in a commerce /
// learning flow never breaks on a notification failure.
const tryNotifyStudent = async (payload) => {
  try {
    await notifyStudent(payload);
  } catch {
    // swallow — notifications are non-critical
  }
};

// ── Admin reads ──
const listNotifications = async (adminId) => {
  const notifications = await findNotificationsForAdmin(adminId);
  return notifications.map(serializeNotification);
};

const unreadCount = async (adminId) => {
  const count = await countUnread(adminId);
  return { count };
};

const markRead = async (adminId, id) => {
  const updated = await markNotificationRead(id, adminId);
  if (!updated) {
    throw createError(404, 'Notification was not found');
  }
  return serializeNotification(updated);
};

const markAllRead = async (adminId) => {
  const result = await markAllReadAdmin(adminId);
  return { updated: result.modifiedCount || 0 };
};

const dismiss = async (adminId, id) => {
  const removed = await dismissNotificationAdmin(id, adminId);
  if (!removed) {
    throw createError(404, 'Notification was not found');
  }
  return { dismissed: true };
};

// ── Student reads ──
const listStudentNotifications = async (studentId, lmsId) => {
  const notifications = await findNotificationsForStudent(studentId, lmsId);
  return notifications.map(serializeNotification);
};

const studentUnreadCount = async (studentId, lmsId) => {
  const count = await countUnreadStudent(studentId, lmsId);
  return { count };
};

const markStudentRead = async (studentId, id) => {
  const updated = await markNotificationReadStudent(id, studentId);
  if (!updated) {
    throw createError(404, 'Notification was not found');
  }
  return serializeNotification(updated);
};

const markAllStudentRead = async (studentId, lmsId) => {
  const result = await markAllReadStudent(studentId, lmsId);
  return { updated: result.modifiedCount || 0 };
};

const dismissStudent = async (studentId, id) => {
  const removed = await dismissNotificationStudent(id, studentId);
  if (!removed) {
    throw createError(404, 'Notification was not found');
  }
  return { dismissed: true };
};

module.exports = {
  serializeNotification,
  notify,
  notifyAdmins,
  notifyStudent,
  tryNotifyStudent,
  listNotifications,
  unreadCount,
  markRead,
  markAllRead,
  dismiss,
  listStudentNotifications,
  studentUnreadCount,
  markStudentRead,
  markAllStudentRead,
  dismissStudent
};
