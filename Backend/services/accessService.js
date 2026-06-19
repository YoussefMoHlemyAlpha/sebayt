const createError = require('http-errors');
const { findAdminById } = require('../models/admin');
const { findRoleById } = require('../models/lmsRole');
const { hasPermission, OWNER_ACCOUNT_TYPE } = require('../config/permissions');

// Resolves the admin's membership (and role) for a given LMS.
// Throws 403 if the admin is not a member of that LMS.
const getMembershipContext = async (adminId, lmsId) => {
  const admin = await findAdminById(adminId);

  if (!admin) {
    throw createError(401, 'Admin account was not found');
  }

  const membership = (admin.Membership || []).find(
    (entry) => String(entry.LMS_ID) === String(lmsId)
  );

  if (!membership) {
    throw createError(403, 'You do not have access to this LMS');
  }

  const role = membership.Role_ID ? await findRoleById(membership.Role_ID) : null;

  return { admin, membership, role };
};

// Like getMembershipContext but also enforces a specific permission.
const requirePermission = async (adminId, lmsId, permissionKey) => {
  const context = await getMembershipContext(adminId, lmsId);

  if (!hasPermission(context.membership, context.role, permissionKey)) {
    throw createError(403, 'You do not have permission to perform this action');
  }

  return context;
};

// Enforces that the admin is the OWNER of the LMS (Decision 30 — owner-only
// actions: ownership transfer, last-owner protections).
const requireOwner = async (adminId, lmsId) => {
  const context = await getMembershipContext(adminId, lmsId);

  if (context.membership.Account_type !== OWNER_ACCOUNT_TYPE) {
    throw createError(403, 'Only the LMS owner can perform this action');
  }

  return context;
};

module.exports = {
  getMembershipContext,
  requirePermission,
  requireOwner
};
