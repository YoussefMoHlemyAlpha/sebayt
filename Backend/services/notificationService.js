const createError = require('http-errors');
const {
  createNotification,
  findNotificationsForAdmin,
  markNotificationRead,
  countUnread
} = require('../models/notification');

const serializeNotification = (notification) => {
  return {
    id: notification._id,
    lmsId: notification.LMS_ID,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    data: notification.data || {},
    read: notification.read,
    createdAt: notification.createdAt
  };
};

// Generic entry point for raising a notification into an admin's inbox.
const notify = async ({ recipientAdminId, lmsId, type, title, message, data }) => {
  return createNotification({
    recipientAdminId,
    LMS_ID: lmsId,
    type,
    title,
    message,
    data: data || {}
  });
};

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

module.exports = {
  serializeNotification,
  notify,
  listNotifications,
  unreadCount,
  markRead
};
