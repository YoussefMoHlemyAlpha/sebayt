const createError = require('http-errors');
const { createRole, findRolesByLms } = require('../models/lmsRole');
const { PERMISSIONS, isValidPermissionKey } = require('../config/permissions');
const { getMembershipContext, requirePermission } = require('./accessService');

const serializeRole = (role) => {
  return {
    id: role.Role_ID || role._id,
    lmsId: role.LMS_ID,
    name: role.Role_Name,
    permissions: role.Permissions || []
  };
};

const getCatalog = () => {
  return PERMISSIONS;
};

const listRoles = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  // Any member of the LMS may view its roles.
  await getMembershipContext(adminId, lmsId);
  const roles = await findRolesByLms(lmsId);

  return roles.map(serializeRole);
};

const createLmsRole = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  const name = String((payload && payload.name) || '').trim();
  const permissions = Array.isArray(payload && payload.permissions) ? payload.permissions : [];

  if (!name) {
    throw createError(400, 'Role name is required');
  }

  const invalidPermission = permissions.find((key) => !isValidPermissionKey(key));

  if (invalidPermission) {
    throw createError(400, `Unknown permission: ${invalidPermission}`);
  }

  await requirePermission(adminId, lmsId, 'manage_roles');

  const role = await createRole({
    LMS_ID: lmsId,
    Role_Name: name,
    Permissions: permissions
  });

  return serializeRole(role);
};

module.exports = {
  serializeRole,
  getCatalog,
  listRoles,
  createLmsRole
};
