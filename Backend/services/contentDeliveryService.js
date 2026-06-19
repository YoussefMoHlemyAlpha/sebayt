/**
 * Protected content delivery (Feature 10 — Decision 44).
 *
 * Resolves a `(kind, id)` pair to a storage key and streams the file with HTTP
 * Range support (so video seeking works). The signature on the request is the
 * access grant — the issuer (course player / admin preview / cert serializer)
 * already ran the access check, so this layer does NOT re-check enrollment.
 */

const createError = require('http-errors');
const { findMediaFileByAnyId } = require('../models/mediaFileModel');
const { findIssuedCertificateByAnyId } = require('../models/issuedCertificate');
const {
  keyOf,
  protectedExists,
  statProtected,
  openProtectedStream,
  contentTypeFor
} = require('../utils/storage');

// Resolve a signed asset to a concrete storage key + display metadata.
// Throws 404 when the asset (or its underlying file) is gone.
const resolveAsset = async (kind, id) => {
  if (kind === 'media') {
    const media = await findMediaFileByAnyId(id);
    if (!media) {
      throw createError(404, 'Media file was not found');
    }
    return { key: keyOf(media.File_URL), filename: media.Title || keyOf(media.File_URL) };
  }

  if (kind === 'certificate') {
    const cert = await findIssuedCertificateByAnyId(id);
    if (!cert || cert.status !== 'issued' || !cert.file_url) {
      throw createError(404, 'Certificate was not found');
    }
    return { key: keyOf(cert.file_url), filename: `certificate-${cert.serial || cert._id}.pdf` };
  }

  throw createError(400, 'Unknown content kind');
};

/**
 * Stream a protected file to the response with Range support.
 * Mirrors the standard partial-content pattern: 206 + Content-Range for a
 * ranged request, 200 + full body otherwise.
 */
const streamProtected = (req, res, key, { contentType, filename, download = false } = {}) => {
  if (!protectedExists(key)) {
    throw createError(404, 'File was not found');
  }

  const stat = statProtected(key);
  const total = stat.size;
  const type = contentType || contentTypeFor(key);

  res.setHeader('Content-Type', type);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, max-age=0, no-store');
  if (download && filename) {
    res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/"/g, '')}"`);
  }

  const range = req.headers.range;
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? parseInt(match[2], 10) : total - 1;

      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`);
        return res.end();
      }

      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', chunkSize);
      return openProtectedStream(key, { start, end }).pipe(res);
    }
  }

  res.status(200);
  res.setHeader('Content-Length', total);
  return openProtectedStream(key).pipe(res);
};

module.exports = {
  resolveAsset,
  streamProtected
};
