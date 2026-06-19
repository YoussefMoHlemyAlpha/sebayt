const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { parsePhoneNumberFromString } = require('libphonenumber-js');
const createError = require('http-errors');
const {
  createAdmin,
  findAdminByEmail,
  findAdminById
} = require('../models/admin');
const { findLmsConfigurationsByIds } = require('../models/lmsConfiguration');
const {
  findPendingInvitesByContact,
  attachInviteeAccount
} = require('../models/invitation');
const { notify } = require('./notificationService');
const { resolvePermissions } = require('../config/permissions');

const TOKEN_SECRET = process.env.AUTH_TOKEN_SECRET || 'sebayt-development-secret';
const TOKEN_TTL = '7d';
const BCRYPT_ROUNDS = 10;

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

// Subdomain labels that may not be claimed by tenants (reserved for the
// platform itself / common infra hosts).
// Reserved subdomain labels (Decision 48): platform route prefixes + common
// infra hosts a tenant must not be able to claim/hijack.
const RESERVED_SUBDOMAINS = new Set([
  'www', 'api', 'admin', 'app', 'dashboard', 'mail', 'static', 'assets', 'cdn',
  'login', 'signin', 'signup', 'register', 'status', 'verify', 'content',
  'uploads', 'health', 'support', 'help', 'blog', 'docs', 'billing', 'account',
  'settings', 'media', 'files', 'store', 'checkout'
]);

// Strict subdomain format (Decision 48): 3–63 chars, lowercase alnum + hyphen,
// no leading/trailing hyphen. Assumes an already-normalized label.
const SUBDOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/;
const isValidSubdomain = (value) => {
  const v = String(value || '');
  return v.length >= 3 && v.length <= 63 && SUBDOMAIN_PATTERN.test(v);
};

// When an LMS is created the creator only provides the subdomain *label*
// (e.g. "academy"); the platform base domain (e.g. ".localhost") is appended
// for display by the frontend. The stored `subdomain` is just this label, so
// the tenant resolves identically across environments (academy.localhost,
// academy.sebayt.com, …). This reduces any input to a clean, single label.
const normalizeSubdomain = (value) => {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]          // drop any path
    .split('.')[0]          // keep only the first label (the subdomain)
    .replace(/[\s_]+/g, '-') // spaces/underscores → hyphen
    .replace(/[^a-z0-9-]/g, '') // strip invalid chars
    .replace(/-+/g, '-')     // collapse repeated hyphens
    .replace(/^-+|-+$/g, ''); // trim leading/trailing hyphens
};

// Standardize a phone number to E.164 (e.g. +201001234567). Returns '' for an
// empty input; throws 400 when a value is provided but is not a valid
// international number.
const normalizePhone = (raw) => {
  const value = String(raw || '').trim();

  if (!value) {
    return '';
  }

  const parsed = parsePhoneNumberFromString(value);

  if (!parsed || !parsed.isValid()) {
    throw createError(400, 'Enter a valid phone number in international format, e.g. +20 100 123 4567');
  }

  return parsed.number;
};

const hashPassword = (password) => bcrypt.hash(String(password), BCRYPT_ROUNDS);

const comparePassword = (password, storedPassword) => {
  if (!storedPassword) {
    return Promise.resolve(false);
  }

  return bcrypt.compare(String(password), storedPassword);
};

const signToken = (adminId) => {
  return jwt.sign({ sub: String(adminId) }, TOKEN_SECRET, { expiresIn: TOKEN_TTL });
};

const verifyToken = (token) => {
  try {
    return jwt.verify(String(token || ''), TOKEN_SECRET);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw createError(401, 'Authentication token has expired');
    }

    throw createError(401, 'Invalid authentication token');
  }
};

const serializeAdmin = (admin) => {
  return {
    id: admin._id,
    name: admin.Name,
    phone: admin.Phone,
    email: admin.Email,
    memberships: admin.Membership || []
  };
};

const serializeLms = (lms) => {
  const verifiedCustomDomains = (lms.customDomains || [])
    .filter((d) => d.status === 'verified')
    .map((d) => d.domain);
  return {
    id: lms.LMS_ID || lms._id,
    name: lms.LMS_Name,
    subdomain: lms.subdomain,
    // Back-compat alias for any consumer still reading `domain` (== subdomain).
    domain: lms.subdomain,
    customDomains: verifiedCustomDomains,
    logo: lms.Logo,
    currency: lms.Currency,
    metadata: lms.Meta_Data
  };
};

// Serialize an LMS together with the requesting admin's membership context
// (account type, role, and effective permissions) for the dashboard switcher.
const serializeLmsWithMembership = (lms, membership, role) => {
  return {
    ...serializeLms(lms),
    accountType: membership ? membership.Account_type : null,
    roleId: membership && membership.Role_ID ? membership.Role_ID : null,
    roleName: role ? role.Role_Name : (membership && membership.Account_type === 'owner' ? 'Owner' : null),
    permissions: resolvePermissions(membership, role)
  };
};

const getAdminIdFromToken = (token) => {
  const payload = verifyToken(token);

  return payload.sub;
};

const ensureAccountPayload = (admin) => {
  if (!admin.name || !admin.email || !admin.password) {
    throw createError(400, 'Admin name, email, and password are required');
  }

  if (String(admin.password).length < 8) {
    throw createError(400, 'Password must be at least 8 characters');
  }
};

// Decision 32: a brand-new account auto-resolves any pending invites that were
// addressed to its email/phone before it existed — they surface in the bell.
const resolvePendingInvitesOnSignup = async (admin) => {
  const invites = await findPendingInvitesByContact({ email: admin.Email, phone: admin.Phone });

  if (!invites.length) {
    return 0;
  }

  await attachInviteeAccount(invites.map((invite) => invite._id), admin._id);

  const lmsIds = [...new Set(invites.map((invite) => String(invite.LMS_ID)))];
  const lmsList = await findLmsConfigurationsByIds(lmsIds);
  const lmsNameById = new Map(lmsList.map((lms) => [String(lms.LMS_ID || lms._id), lms.LMS_Name]));

  for (const invite of invites) {
    const lmsName = lmsNameById.get(String(invite.LMS_ID)) || 'an LMS';
    await notify({
      recipientAdminId: admin._id,
      lmsId: invite.LMS_ID,
      type: 'invitation',
      title: 'You have a team invitation',
      message: `You've been invited to join ${lmsName}. Accept it to come on board.`,
      data: { invitationId: invite._id, lmsId: invite.LMS_ID, lmsName }
    });
  }

  return invites.length;
};

// Stage 1 of onboarding: create the admin account only. The admin chooses to
// create or join an LMS afterwards, so they start with no memberships.
const signupAdminAccount = async (payload) => {
  const adminInput = (payload && payload.admin) || {};

  ensureAccountPayload(adminInput);

  const email = normalizeEmail(adminInput.email);
  const phone = normalizePhone(adminInput.phone);
  const existingAdmin = await findAdminByEmail(email);

  if (existingAdmin) {
    throw createError(409, 'An admin account already exists with this email');
  }

  const admin = await createAdmin({
    Name: adminInput.name,
    Phone: phone,
    Email: email,
    Password: await hashPassword(adminInput.password),
    Membership: []
  });

  const pendingInvites = await resolvePendingInvitesOnSignup(admin);

  return {
    token: signToken(admin._id),
    admin: serializeAdmin(admin),
    lms: [],
    pendingInvites
  };
};

const signinAdmin = async (payload) => {
  const email = normalizeEmail(payload.email);
  const password = String(payload.password || '');
  const admin = await findAdminByEmail(email);

  if (!admin || !(await comparePassword(password, admin.Password))) {
    throw createError(401, 'Invalid email or password');
  }

  const lmsIds = (admin.Membership || []).map((membership) => membership.LMS_ID);
  const lmsConfigurations = await findLmsConfigurationsByIds(lmsIds);

  return {
    token: signToken(admin._id),
    admin: serializeAdmin(admin),
    lms: lmsConfigurations.map(serializeLms)
  };
};

const getAdminSession = async (token) => {
  const payload = verifyToken(token);
  const admin = await findAdminById(payload.sub);

  if (!admin) {
    throw createError(401, 'Admin account was not found');
  }

  const lmsIds = (admin.Membership || []).map((membership) => membership.LMS_ID);
  const lmsConfigurations = await findLmsConfigurationsByIds(lmsIds);

  return {
    admin: serializeAdmin(admin),
    lms: lmsConfigurations.map(serializeLms)
  };
};

module.exports = {
  signupAdminAccount,
  RESERVED_SUBDOMAINS,
  isValidSubdomain,
  signinAdmin,
  getAdminSession,
  verifyToken,
  getAdminIdFromToken,
  serializeLms,
  serializeLmsWithMembership,
  normalizeEmail,
  normalizeSubdomain,
  normalizePhone
};
