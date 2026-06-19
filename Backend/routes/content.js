/**
 * Signed protected-content delivery (Feature 10 — Decision 44).
 *
 * GET /api/content/:kind/:id?exp=&sig=
 *
 * No JWT: the short-lived HMAC signature IS the access grant (minted only at
 * access-checked issue points), so a plain <video>/<iframe> can load it and
 * Range requests work for seeking. `kind` is `media` or `certificate`.
 */

const express = require('express');
const createError = require('http-errors');
const router = express.Router();
const { verifyContentSignature } = require('../utils/signedContentUrl');
const { resolveAsset, streamProtected } = require('../services/contentDeliveryService');

router.get('/:kind/:id', async (req, res, next) => {
  try {
    const { kind, id } = req.params;
    const { exp, sig } = req.query;

    if (!verifyContentSignature(kind, id, exp, sig)) {
      throw createError(403, 'This link has expired or is invalid');
    }

    const { key, filename } = await resolveAsset(kind, id);
    // Certificates download as a file; media streams inline (video/iframe).
    return streamProtected(req, res, key, { filename, download: kind === 'certificate' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
