/**
 * Feature 11 migration (Decisions 47–49) — evolve tenant addressing from the
 * single `LMS_Domain` string into `subdomain` + `customDomains[]` +
 * `previousSubdomains[]`.
 *
 * Idempotent: for every lms_configurations doc that still has `LMS_Domain` and
 * no `subdomain`, copy the value into `subdomain`, initialise the new arrays,
 * and unset the legacy field. Also drops the stale `LMS_Domain_1` unique index
 * so it stops enforcing uniqueness on a field that no longer exists.
 */

const mongoose = require('mongoose');

const seedDomains = async () => {
  const collection = mongoose.connection.db.collection('lms_configurations');

  const rows = await collection
    .find({ LMS_Domain: { $exists: true }, subdomain: { $exists: false } })
    .toArray();

  let migrated = 0;
  for (const row of rows) {
    await collection.updateOne(
      { _id: row._id },
      {
        $set: {
          subdomain: String(row.LMS_Domain).toLowerCase().trim(),
          customDomains: row.customDomains || [],
          previousSubdomains: row.previousSubdomains || []
        },
        $unset: { LMS_Domain: '' }
      }
    );
    migrated += 1;
  }

  // Drop the legacy unique index if it survives from the old schema.
  try {
    const indexes = await collection.indexes();
    if (indexes.some((idx) => idx.name === 'LMS_Domain_1')) {
      await collection.dropIndex('LMS_Domain_1');
    }
  } catch {
    // best-effort — a missing index is fine
  }

  return migrated;
};

module.exports = { seedDomains };
