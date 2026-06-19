/**
 * Access-expiry notifications (Feature 9 — Decision 42).
 *
 * Two matrix events are time-based rather than action-triggered:
 *   - "Access expiring soon"  → Student   (Decisions 5 / 13)
 *   - "Access expired"        → Student   (Decision 13)
 *
 * They cannot be emitted from a request handler because no user action marks the
 * moment an enrollment crosses its expiry. This module scans enrollments and
 * emits the nudge, deduping so each enrollment is notified at most once per state
 * (Decision 42 edge — "one nudge, not daily").
 *
 * Wiring this to a real scheduler/cron is DEFERRED (consistent with the repo's
 * deferred Caddy/cron stance). For now it is invoked manually via
 * `node scripts/notifyExpiringAccess.js`.
 */

const { findEnrollmentsByExpiryRange } = require('../models/enrollment');
const { studentNotificationExists } = require('../models/notification');
const { notifyStudent } = require('./notificationService');

const DAY_MS = 24 * 60 * 60 * 1000;

// How far ahead counts as "expiring soon", and how far back we still bother to
// emit an "expired" notice (avoids spamming about ancient enrollments).
const EXPIRING_SOON_DAYS = 7;
const EXPIRED_LOOKBACK_DAYS = 7;

const assetLabel = (assetType) => {
  if (assetType === 'Platform') return 'platform access';
  if (assetType) return `your ${String(assetType).toLowerCase()}`;
  return 'your access';
};

/**
 * Scan enrollments around their expiry and emit one-shot notifications.
 *
 * @param {Date} [now] - injectable clock for tests.
 * @returns {Promise<{ scanned, expiringNotified, expiredNotified, skipped }>}
 */
const runExpiryNotifications = async (now = new Date()) => {
  const from = new Date(now.getTime() - EXPIRED_LOOKBACK_DAYS * DAY_MS);
  const to = new Date(now.getTime() + EXPIRING_SOON_DAYS * DAY_MS);

  const enrollments = await findEnrollmentsByExpiryRange(from, to);

  const stats = { scanned: enrollments.length, expiringNotified: 0, expiredNotified: 0, skipped: 0 };

  for (const enrollment of enrollments) {
    const expiresAt = new Date(enrollment.Expires_At);
    const expired = expiresAt.getTime() <= now.getTime();
    const type = expired ? 'access_expired' : 'access_expiring';

    // Dedupe — one nudge per enrollment per state.
    const already = await studentNotificationExists(enrollment.Student_ID, type, enrollment._id);
    if (already) {
      stats.skipped += 1;
      continue;
    }

    const label = assetLabel(enrollment.asset_type);
    const data = {
      enrollmentId: String(enrollment._id),
      assetType: enrollment.asset_type,
      assetId: enrollment.asset_id ? String(enrollment.asset_id) : null,
      expiresAt: enrollment.Expires_At,
      link: '/learn'
    };

    try {
      if (expired) {
        await notifyStudent({
          recipientStudentId: enrollment.Student_ID,
          lmsId: enrollment.LMS_ID,
          type,
          title: 'Access expired',
          message: `Access to ${label} has expired. Renew or request an extension to keep learning.`,
          data
        });
        stats.expiredNotified += 1;
      } else {
        await notifyStudent({
          recipientStudentId: enrollment.Student_ID,
          lmsId: enrollment.LMS_ID,
          type,
          title: 'Access expiring soon',
          message: `Access to ${label} expires on ${expiresAt.toLocaleDateString()}. Renew or request an extension to keep learning.`,
          data
        });
        stats.expiringNotified += 1;
      }
    } catch {
      // best-effort — keep scanning the rest
      stats.skipped += 1;
    }
  }

  return stats;
};

module.exports = {
  runExpiryNotifications,
  EXPIRING_SOON_DAYS,
  EXPIRED_LOOKBACK_DAYS
};
