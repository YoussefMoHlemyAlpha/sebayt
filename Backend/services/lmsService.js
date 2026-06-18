const createError = require('http-errors');
const { findAdminById, addMembership } = require('../models/admin');
const {
  createLmsConfiguration,
  findLmsConfigurationByDomain,
  findLmsConfigurationsByIds
} = require('../models/lmsConfiguration');
const { findRoleById } = require('../models/lmsRole');
const {
  serializeLmsWithMembership,
  normalizeSubdomain,
  RESERVED_SUBDOMAINS
} = require('./adminService');

// Returns every LMS the admin has a membership in, each augmented with the
// admin's account type, role, and effective permissions. Source of truth for
// the sidebar LMS switcher.
const listAdminLms = async (adminId) => {
  const admin = await findAdminById(adminId);

  if (!admin) {
    throw createError(401, 'Admin account was not found');
  }

  const memberships = admin.Membership || [];
  const lmsIds = memberships.map((membership) => membership.LMS_ID);
  const lmsConfigurations = await findLmsConfigurationsByIds(lmsIds);

  const lmsById = new Map(
    lmsConfigurations.map((lms) => [String(lms.LMS_ID || lms._id), lms])
  );

  const result = [];

  for (const membership of memberships) {
    const lms = lmsById.get(String(membership.LMS_ID));

    if (!lms) {
      continue;
    }

    const role = membership.Role_ID ? await findRoleById(membership.Role_ID) : null;
    result.push(serializeLmsWithMembership(lms, membership, role));
  }

  return result;
};

// Creates a brand new LMS for an existing admin and assigns them as owner
// (full access). Mirrors the owner-on-create behavior of signup.
const createLmsForAdmin = async (adminId, lmsData) => {
  const admin = await findAdminById(adminId);

  if (!admin) {
    throw createError(401, 'Admin account was not found');
  }

  const data = lmsData || {};

  if (!data.name || !data.domain) {
    throw createError(400, 'LMS name and subdomain are required');
  }

  const domain = normalizeSubdomain(data.domain);

  if (domain.length < 3) {
    throw createError(400, 'Subdomain must be at least 3 characters (letters, numbers, hyphens)');
  }

  if (RESERVED_SUBDOMAINS.has(domain)) {
    throw createError(409, 'This subdomain is reserved, please choose another');
  }

  const existingLms = await findLmsConfigurationByDomain(domain);

  if (existingLms) {
    throw createError(409, 'This subdomain is already taken');
  }

  const lms = await createLmsConfiguration({
    LMS_Name: data.name,
    LMS_Domain: domain,
    Currency: data.currency || 'USD',
    Logo: data.logo || '',
    Meta_Data: {
      academyType: data.academyType || 'online-academy',
      createdFrom: 'dashboard'
    },
    regestiration_settings: []
  });

  const membership = { LMS_ID: lms.LMS_ID, Account_type: 'owner' };
  await addMembership(adminId, membership);

  return serializeLmsWithMembership(lms, membership, null);
};

module.exports = {
  listAdminLms,
  createLmsForAdmin
};
