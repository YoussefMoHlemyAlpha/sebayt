/**
 * Integration tests for Feature 9 — Notifications (Decisions 41–43).
 *
 * Run with: node Backend/tests/notifications.test.js
 *
 * In-memory MongoDB. Covers: audience-scoped emit + serialize shape, admin vs
 * student list scoping, mark-read (sets readAt), mark-all-read, dismiss (delete),
 * and the access-expiry job's one-nudge dedupe.
 */

const assert = require('assert');
const mongoose = require('mongoose');

let MongoMemoryServer;
try {
  MongoMemoryServer = require('mongodb-memory-server').MongoMemoryServer;
} catch {
  console.error('❌ Missing devDependency. Run: npm install --save-dev mongodb-memory-server');
  process.exit(1);
}

const {
  notify,
  notifyStudent,
  listNotifications,
  listStudentNotifications,
  unreadCount,
  studentUnreadCount,
  markRead,
  markStudentRead,
  markAllStudentRead,
  dismissStudent
} = require('../services/notificationService');
const { Notification } = require('../models/notification');
const { createEnrollment } = require('../models/enrollment');
const { runExpiryNotifications } = require('../services/accessExpiryService');

let mongoServer;

const setup = async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
};

const teardown = async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
};

const run = async () => {
  console.log('Feature 9 — Notifications (integration)');
  await setup();
  try {
    const lmsId = new mongoose.Types.ObjectId();
    const adminId = new mongoose.Types.ObjectId();
    const studentId = new mongoose.Types.ObjectId();
    const otherStudentId = new mongoose.Types.ObjectId();

    // ── Emit + serialize shape ──
    await notify({
      recipientAdminId: adminId,
      lmsId,
      type: 'sale',
      title: 'New sale',
      message: 'A student purchased 1 item.',
      data: { total: 10, link: '/dashboard/payments' }
    });
    await notifyStudent({
      recipientStudentId: studentId,
      lmsId,
      type: 'receipt',
      title: 'Order confirmed',
      message: 'Your order is confirmed.',
      data: { link: '/orders' }
    });
    // A notification for a different student (scoping guard).
    await notifyStudent({
      recipientStudentId: otherStudentId,
      lmsId,
      type: 'receipt',
      title: 'Other order',
      message: 'Not yours.',
      data: {}
    });

    const adminList = await listNotifications(adminId);
    assert.strictEqual(adminList.length, 1, 'admin sees only their own notification');
    const adminNote = adminList[0];
    assert.strictEqual(adminNote.audience, 'admin', 'audience is admin');
    assert.strictEqual(adminNote.channel, 'in_app', 'channel defaults to in_app');
    assert.strictEqual(adminNote.link, '/dashboard/payments', 'link surfaced from data');
    assert.strictEqual(adminNote.read, false, 'starts unread');
    assert.strictEqual(adminNote.readAt, null, 'readAt null until read');
    console.log('  ✓ admin emit + serialize shape');

    const studentList = await listStudentNotifications(studentId, lmsId);
    assert.strictEqual(studentList.length, 1, 'student sees only their own notification');
    assert.strictEqual(studentList[0].audience, 'student', 'audience is student');
    assert.strictEqual(studentList[0].type, 'receipt', 'correct type');
    console.log('  ✓ student emit + audience/LMS scoping');

    // ── Unread counts ──
    assert.strictEqual((await unreadCount(adminId)).count, 1, 'admin unread = 1');
    assert.strictEqual((await studentUnreadCount(studentId, lmsId)).count, 1, 'student unread = 1');

    // ── Mark-read sets readAt ──
    const readAdmin = await markRead(adminId, adminNote.id);
    assert.strictEqual(readAdmin.read, true, 'marked read');
    assert.ok(readAdmin.readAt, 'readAt set on mark-read');
    assert.strictEqual((await unreadCount(adminId)).count, 0, 'admin unread cleared');
    console.log('  ✓ mark-read sets readAt + clears unread');

    // ── Student mark-all-read ──
    await notifyStudent({ recipientStudentId: studentId, lmsId, type: 'info', title: 'x', message: 'y', data: {} });
    assert.strictEqual((await studentUnreadCount(studentId, lmsId)).count, 2, 'two unread before mark-all');
    await markAllStudentRead(studentId, lmsId);
    assert.strictEqual((await studentUnreadCount(studentId, lmsId)).count, 0, 'mark-all clears unread');
    console.log('  ✓ student mark-all-read');

    // ── Dismiss deletes ──
    const before = await listStudentNotifications(studentId, lmsId);
    await dismissStudent(studentId, before[0].id);
    const after = await listStudentNotifications(studentId, lmsId);
    assert.strictEqual(after.length, before.length - 1, 'dismiss removes the row');
    // Dismissing a foreign student's notification must 404 (scoping).
    await assert.rejects(() => markStudentRead(otherStudentId, before[0].id), /not be found|not found/i);
    console.log('  ✓ dismiss deletes + cross-student guard');

    // ── Access-expiry job dedupe (one nudge per enrollment per state) ──
    const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000); // 3 days out
    await createEnrollment({
      LMS_ID: lmsId,
      Student_ID: studentId,
      Date_Of_Enrollment: new Date(),
      asset_type: 'Course',
      asset_id: new mongoose.Types.ObjectId(),
      Expires_At: soon
    });

    const first = await runExpiryNotifications();
    assert.strictEqual(first.expiringNotified, 1, 'first run notifies expiring enrollment');
    const second = await runExpiryNotifications();
    assert.strictEqual(second.expiringNotified, 0, 'second run is deduped');
    const expiringCount = await Notification.countDocuments({
      recipientStudentId: studentId,
      type: 'access_expiring'
    });
    assert.strictEqual(expiringCount, 1, 'exactly one expiring notification exists');
    console.log('  ✓ access-expiry job emits once, then dedupes');

    console.log('\n✅ All Feature 9 notification tests passed.');
  } finally {
    await teardown();
  }
};

run().catch((error) => {
  console.error('\n❌ Test failed:', error);
  teardown().finally(() => process.exit(1));
});
