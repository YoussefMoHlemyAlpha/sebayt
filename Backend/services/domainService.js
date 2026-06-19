/**
 * Tenant domains (Feature 11 — Decisions 47–49).
 *
 * Manages a tenant's canonical `subdomain` (change-with-grace) and its verified
 * `customDomains[]` (DNS ownership verification; SSL/Caddy deferred). All
 * mutations are gated by `manage_settings`.
 */

const crypto = require('crypto');
const dns = require('dns').promises;
const createError = require('http-errors');
const { requirePermission } = require('./accessService');
const {
  findLmsConfigurationById,
  findLmsBySubdomain,
  findLmsByCustomDomain
} = require('../models/lmsConfiguration');
const {
  normalizeSubdomain,
  isValidSubdomain,
  RESERVED_SUBDOMAINS
} = require('./adminService');

// Old subdomains keep redirecting for this long after a rename (Decision 48).
const GRACE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

// Platform base domain that subdomains hang off (no port — display/uniqueness).
const platformBaseDomain = () =>
  String(process.env.STOREFRONT_BASE_DOMAIN || 'localhost').toLowerCase().split(':')[0];

// Reduce a custom-domain input to a bare lowercase host (no protocol/path/port).
const normalizeCustomDomain = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0]
    .replace(/\.$/, '');

// Basic FQDN check: at least two dot-separated labels, valid label chars.
const FQDN_PATTERN = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const isValidCustomDomain = (value) => FQDN_PATTERN.test(value);

const loadOwnedLms = async (adminId, lmsId) => {
  await requirePermission(adminId, lmsId, 'manage_settings');
  const lms = await findLmsConfigurationById(lmsId);
  if (!lms) {
    throw createError(404, 'LMS was not found');
  }
  return lms;
};

// ── Subdomain availability (wizard live check) ──
const checkSubdomainAvailability = async (subdomain) => {
  const label = normalizeSubdomain(subdomain);

  if (!isValidSubdomain(label)) {
    return { subdomain: label, available: false, reason: 'invalid' };
  }
  if (RESERVED_SUBDOMAINS.has(label)) {
    return { subdomain: label, available: false, reason: 'reserved' };
  }
  // Taken by an active subdomain OR an in-grace previous subdomain of any tenant.
  const taken = await findLmsByCustomDomain(label);
  if (taken) {
    return { subdomain: label, available: false, reason: 'taken' };
  }
  return { subdomain: label, available: true, reason: null };
};

// ── Change subdomain (Decision 48 — old one redirects for the grace window) ──
const changeSubdomain = async (adminId, lmsId, newSubdomain) => {
  const lms = await loadOwnedLms(adminId, lmsId);
  const label = normalizeSubdomain(newSubdomain);

  if (!isValidSubdomain(label)) {
    throw createError(400, 'Subdomain must be 3–63 characters: lowercase letters, numbers, and hyphens (not at the ends)');
  }
  if (RESERVED_SUBDOMAINS.has(label)) {
    throw createError(409, 'This subdomain is reserved, please choose another');
  }
  if (label === lms.subdomain) {
    throw createError(400, 'That is already your subdomain');
  }
  const taken = await findLmsByCustomDomain(label);
  if (taken && String(taken.LMS_ID || taken._id) !== String(lms.LMS_ID || lms._id)) {
    throw createError(409, 'This subdomain is already taken');
  }

  // Park the current subdomain as a redirecting alias for the grace window.
  const expiresAt = new Date(Date.now() + GRACE_DAYS * DAY_MS);
  lms.previousSubdomains = [
    ...(lms.previousSubdomains || []).filter((p) => p.subdomain !== label),
    { subdomain: lms.subdomain, releasedAt: new Date(), expiresAt }
  ];
  lms.subdomain = label;
  await lms.save();

  return listDomains(adminId, lmsId);
};

// ── Custom domains (Decision 49) ──
const addCustomDomain = async (adminId, lmsId, domain) => {
  const lms = await loadOwnedLms(adminId, lmsId);
  const host = normalizeCustomDomain(domain);

  if (!isValidCustomDomain(host)) {
    throw createError(400, 'Enter a valid domain, e.g. learn.example.com');
  }
  if (host === `${lms.subdomain}.${platformBaseDomain()}`) {
    throw createError(400, 'That is your platform subdomain — no need to add it as a custom domain');
  }
  // Global uniqueness: not a subdomain / custom domain / in-grace alias of any tenant.
  const claimed = await findLmsByCustomDomain(host);
  if (claimed) {
    throw createError(409, 'This domain is already in use');
  }
  if ((lms.customDomains || []).some((d) => d.domain === host)) {
    throw createError(409, 'This domain is already added');
  }

  const verificationToken = `sebayt-verify-${crypto.randomBytes(16).toString('hex')}`;
  lms.customDomains = [
    ...(lms.customDomains || []),
    {
      domain: host,
      status: 'pending',
      verificationToken,
      verificationMethod: 'TXT',
      addedAt: new Date(),
      verifiedAt: null,
      lastCheckedAt: null
    }
  ];
  await lms.save();

  return {
    domain: host,
    status: 'pending',
    dnsRecords: buildDnsRecords(host, verificationToken, lms.subdomain)
  };
};

// The records the tenant must publish to prove ownership (Decision 49).
const buildDnsRecords = (host, token, subdomain) => [
  { type: 'TXT', name: `_sebayt-verify.${host}`, value: token },
  { type: 'CNAME', name: host, value: `${subdomain}.${platformBaseDomain()}` }
];

const verifyCustomDomain = async (adminId, lmsId, domain) => {
  const lms = await loadOwnedLms(adminId, lmsId);
  const host = normalizeCustomDomain(domain);

  const entry = (lms.customDomains || []).find((d) => d.domain === host);
  if (!entry) {
    throw createError(404, 'Custom domain was not found');
  }

  let verified = false;
  // Dev/test bypass — real DNS won't resolve on localhost (mirrors PAYMENT_SANDBOX_MODE).
  if (process.env.DOMAIN_VERIFY_SANDBOX === 'true') {
    verified = true;
  } else {
    try {
      const records = await dns.resolveTxt(`_sebayt-verify.${host}`);
      const flat = records.map((chunks) => chunks.join('')).map((s) => s.trim());
      verified = flat.includes(entry.verificationToken);
    } catch {
      verified = false;
    }
  }

  entry.status = verified ? 'verified' : 'failed';
  entry.lastCheckedAt = new Date();
  if (verified) {
    entry.verifiedAt = new Date();
  }
  lms.markModified('customDomains');
  await lms.save();

  return { domain: host, status: entry.status, verifiedAt: entry.verifiedAt || null };
};

const removeCustomDomain = async (adminId, lmsId, domain) => {
  const lms = await loadOwnedLms(adminId, lmsId);
  const host = normalizeCustomDomain(domain);

  const before = (lms.customDomains || []).length;
  lms.customDomains = (lms.customDomains || []).filter((d) => d.domain !== host);
  if (lms.customDomains.length === before) {
    throw createError(404, 'Custom domain was not found');
  }
  await lms.save();

  return listDomains(adminId, lmsId);
};

// ── Settings payload ──
const listDomains = async (adminId, lmsId) => {
  const lms = await loadOwnedLms(adminId, lmsId);
  const base = platformBaseDomain();
  const now = Date.now();

  return {
    subdomain: lms.subdomain,
    base,
    canonicalHost: `${lms.subdomain}.${base}`,
    customDomains: (lms.customDomains || []).map((d) => ({
      domain: d.domain,
      status: d.status,
      verificationMethod: d.verificationMethod,
      dnsRecords: d.status === 'verified' ? [] : buildDnsRecords(d.domain, d.verificationToken, lms.subdomain),
      addedAt: d.addedAt,
      verifiedAt: d.verifiedAt || null
    })),
    previousSubdomains: (lms.previousSubdomains || [])
      .filter((p) => new Date(p.expiresAt).getTime() > now)
      .map((p) => ({ subdomain: p.subdomain, expiresAt: p.expiresAt }))
  };
};

module.exports = {
  GRACE_DAYS,
  platformBaseDomain,
  normalizeCustomDomain,
  isValidCustomDomain,
  checkSubdomainAvailability,
  changeSubdomain,
  addCustomDomain,
  verifyCustomDomain,
  removeCustomDomain,
  listDomains
};
