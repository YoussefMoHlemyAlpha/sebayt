const createError = require('http-errors');
const {
  createRole,
  findRolesByLms,
  findRoleById,
  updateRole,
  deleteRole
} = require('../models/lmsRole');
const { countMembersWithRole } = require('../models/admin');
const { countActiveInvitesUsingRole } = require('../models/invitation');
const { PERMISSIONS, isValidPermissionKey } = require('../config/permissions');
const { getMembershipContext, requirePermission } = require('./accessService');

const serializeRole = (role, extra = {}) => {
  return {
    id: role.Role_ID || role._id,
    lmsId: role.LMS_ID,
    name: role.Role_Name,
    permissions: role.Permissions || [],
    ...extra
  };
};

const getCatalog = () => {
  return PERMISSIONS;
};

// How many members + pending invites currently reference a role (delete guard).
const countRoleAssignments = async (lmsId, roleId) => {
  const [members, invites] = await Promise.all([
    countMembersWithRole(lmsId, roleId),
    countActiveInvitesUsingRole(lmsId, roleId)
  ]);
  return { members, invites, total: members + invites };
};

const validateRolePayload = (payload) => {
  const name = String((payload && payload.name) || '').trim();
  const permissions = Array.isArray(payload && payload.permissions) ? payload.permissions : [];

  if (!name) {
    throw createError(400, 'Role name is required');
  }

  const invalidPermission = permissions.find((key) => !isValidPermissionKey(key));
  if (invalidPermission) {
    throw createError(400, `Unknown permission: ${invalidPermission}`);
  }

  return { name, permissions };
};

const listRoles = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  // Any member of the LMS may view its roles.
  await getMembershipContext(adminId, lmsId);
  const roles = await findRolesByLms(lmsId);

  // Annotate each role with how many members hold it (live-edit/delete UX).
  return Promise.all(
    roles.map(async (role) => {
      const counts = await countRoleAssignments(lmsId, role.Role_ID || role._id);
      return serializeRole(role, { assignedCount: counts.members, pendingInviteCount: counts.invites });
    })
  );
};

const createLmsRole = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  const { name, permissions } = validateRolePayload(payload);

  await requirePermission(adminId, lmsId, 'manage_roles');

  const role = await createRole({
    LMS_ID: lmsId,
    Role_Name: name,
    Permissions: permissions
  });

  return serializeRole(role, { assignedCount: 0, pendingInviteCount: 0 });
};

// Edits apply live — permission resolution is already per-request (Decision 31).
const updateLmsRole = async (adminId, lmsId, roleId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  const { name, permissions } = validateRolePayload(payload);

  await requirePermission(adminId, lmsId, 'manage_roles');

  const existing = await findRoleById(roleId);
  if (!existing || String(existing.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Role was not found');
  }

  const role = await updateRole(roleId, { Role_Name: name, Permissions: permissions });
  const counts = await countRoleAssignments(lmsId, roleId);
  return serializeRole(role, { assignedCount: counts.members, pendingInviteCount: counts.invites });
};

// A role still assigned to members (or pending invites) cannot be deleted (Decision 31).
const deleteLmsRole = async (adminId, lmsId, roleId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_roles');

  const existing = await findRoleById(roleId);
  if (!existing || String(existing.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Role was not found');
  }

  const counts = await countRoleAssignments(lmsId, roleId);
  if (counts.total > 0) {
    const parts = [];
    if (counts.members) {
      parts.push(`${counts.members} member${counts.members === 1 ? '' : 's'}`);
    }
    if (counts.invites) {
      parts.push(`${counts.invites} pending invite${counts.invites === 1 ? '' : 's'}`);
    }
    throw createError(
      409,
      `This role is still assigned to ${parts.join(' and ')}. Reassign or remove them first.`
    );
  }

  await deleteRole(roleId);
  return { id: roleId };
};

module.exports = {
  serializeRole,
  getCatalog,
  listRoles,
  createLmsRole,
  updateLmsRole,
  deleteLmsRole
};
