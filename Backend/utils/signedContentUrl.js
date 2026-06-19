/**
 * Short-lived signed content URLs (Feature 10 — Decision 44).
 *
 * Protected assets (course video/content, certificate PDFs) are never served
 * from a public static path. Instead, an access-checked issuer (the course
 * player payload, the admin preview endpoint, the certificate serializer) mints
 * a signed, expiring URL to `/api/content/:kind/:id`. The delivery route trusts
 * the signature as the grant — it does not re-check enrollment — so the URL can
 * be loaded by a plain <video>/<iframe> (no Authorization header) and supports
 * HTTP Range requests for seeking.
 *
 * The signature is HMAC-SHA256 over `kind:id:exp`, keyed by CONTENT_URL_SECRET
 * (falling back to AUTH_TOKEN_SECRET so no new env var is strictly required).
 */

const crypto = require('crypto');

const CONTENT_KINDS = ['media', 'certificate'];
const DEFAULT_TTL_SECONDS = 6 * 60 * 60; // 6h — long enough for a viewing session

const secret = () =>
  process.env.CONTENT_URL_SECRET || process.env.AUTH_TOKEN_SECRET || 'sebayt-dev-content-secret';

const computeSignature = (kind, id, exp) =>
  crypto.createHmac('sha256', secret()).update(`${kind}:${id}:${exp}`).digest('hex');

/**
 * Build a signed, expiring URL for a protected asset.
 * @returns {{ url: string, expiresAt: Date }}
 */
const signContentUrl = (kind, id, ttlSeconds = DEFAULT_TTL_SECONDS) => {
  if (!CONTENT_KINDS.includes(kind)) {
    throw new Error(`Unknown content kind: ${kind}`);
  }
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = computeSignature(kind, String(id), exp);
  const url = `/api/content/${kind}/${encodeURIComponent(String(id))}?exp=${exp}&sig=${sig}`;
  return { url, expiresAt: new Date(exp * 1000) };
};

/**
 * Verify a signature for a protected asset. Constant-time compare; rejects an
 * expired or malformed token. Returns boolean (never throws).
 */
const verifyContentSignature = (kind, id, exp, sig) => {
  if (!CONTENT_KINDS.includes(kind) || !id || !exp || !sig) {
    return false;
  }
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = computeSignature(kind, String(id), expNum);
  const provided = String(sig);
  if (provided.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
};

module.exports = {
  CONTENT_KINDS,
  DEFAULT_TTL_SECONDS,
  signContentUrl,
  verifyContentSignature
};
