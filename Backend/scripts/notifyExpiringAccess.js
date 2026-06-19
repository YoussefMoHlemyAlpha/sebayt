#!/usr/bin/env node
/**
 * Access-expiry notification job runner (Feature 9 — Decision 42).
 *
 * Connects to MongoDB, emits "access expiring soon" / "access expired"
 * notifications (deduped per enrollment + state), then exits.
 *
 * Run manually:  node scripts/notifyExpiringAccess.js
 *
 * Wiring this to a real scheduler/cron is DEFERRED (see CLAUDE.md / Decision 42)
 * — drop it into cron, a platform scheduler, or `setInterval` once that infra
 * lands. It is idempotent, so running it repeatedly is safe.
 */

require('dotenv').config();
const mongoose = require('mongoose');
const connectDatabase = require('../config/database');
const { runExpiryNotifications } = require('../services/accessExpiryService');

(async () => {
  try {
    await connectDatabase();
    const stats = await runExpiryNotifications();
    console.log(
      `Access-expiry job done — scanned ${stats.scanned}, ` +
        `expiring ${stats.expiringNotified}, expired ${stats.expiredNotified}, skipped ${stats.skipped}.`
    );
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('Access-expiry job failed:', error.message);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  }
})();
