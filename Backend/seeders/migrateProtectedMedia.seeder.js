/**
 * Feature 10 migration (Decisions 44/45) — move legacy public files into
 * protected storage.
 *
 * Historically course media and certificate PDFs were written to the public
 * `/uploads` dir and their `File_URL` / `file_url` stored as `/uploads/<name>`.
 * Decision 44 requires those to be served only through the signed delivery
 * route. This idempotently moves each such file into PROTECTED_DIR and rewrites
 * the stored value to the bare storage key.
 *
 * Safe to re-run: rows already holding a bare key are skipped, and the delivery
 * route's legacy fallback covers any file that cannot be physically moved.
 */

const {
  findMediaFilesWithPublicUrl,
  updateMediaFile
} = require('../models/mediaFileModel');
const {
  findIssuedCertificatesWithPublicUrl,
  updateIssuedCertificate
} = require('../models/issuedCertificate');
const { moveToProtected, keyOf } = require('../utils/storage');

const seedProtectedMedia = async () => {
  let migrated = 0;

  // Media files (Video/Content).
  const mediaRows = await findMediaFilesWithPublicUrl();
  for (const media of mediaRows) {
    const key = moveToProtected(media.File_URL) || keyOf(media.File_URL);
    await updateMediaFile(media.LMS_ID, media._id, { File_URL: key });
    migrated += 1;
  }

  // Certificate PDFs.
  const certRows = await findIssuedCertificatesWithPublicUrl();
  for (const cert of certRows) {
    const key = moveToProtected(cert.file_url) || keyOf(cert.file_url);
    await updateIssuedCertificate(cert.LMS_ID, cert._id, { file_url: key });
    migrated += 1;
  }

  return migrated;
};

module.exports = { seedProtectedMedia };
