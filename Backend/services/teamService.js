/**
 * Team & ownership management (Feature 6 — Decision 30).
 *
 * Member roster + role changes + removal are gated by `manage_roles`.
 * Ownership transfer and last-owner protection are owner-only. The transfer
 * is modelled as an `ownership_transfer` invitation (reusing the invitation
 * collection); acceptance performs an atomic owner swap via
 * `applyOwnershipTransfer`.
 */

const createError = require('http-errors');
const {
  findAdminById,
  findAdminsByLms,
  updateMembership,
  removeMembership,
  countOwnersOfLms
} = require('../models/admin');
const { findRoleById } = require('../models/lmsRole');
const { findLmsConfigurationsByIds } = require('../models/lmsConfiguration');
const {
  createInvitation,
  findPendingTransferForLms,
  updateInvitation
} = require('../models/invitation');
const { requirePermission, requireOwner } = require('./accessService');
const { notify } = require('./notificationService');
const { OWNER_ACCOUNT_TYPE } = require('../config/permissions');

const INVITE_TTL_DAYS = 14;
const computeExpiry = () => new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);

const membershipFor = (admin, lmsId) =>
  (admin.Membership || []).find((entry) => String(entry.LMS_ID) === String(lmsId));

const lmsNameOf = async (lmsId) => {
  const list = await findLmsConfigurationsByIds([lmsId]);
  return list[0] ? list[0].LMS_Name : 'an LMS';
};

// Roster of every admin who belongs to this LMS, with their resolved role.
const listTeamMembers = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }
  await requirePermission(adminId, lmsId, 'manage_roles');

  const admins = await findAdminsByLms(lmsId);
  const roleCache = new Map();

  const members = [];
  for (const admin of admins) {
    const membership = membershipFor(admin, lmsId);
    if (!membership) {
      continue;
    }

    let roleName = null;
    if (membership.Role_ID) {
      const key = String(membership.Role_ID);
      if (!roleCache.has(key)) {
        const role = await findRoleById(membership.Role_ID);
        roleCache.set(key, role ? role.Role_Name : null);
      }
      roleName = roleCache.get(key);
    }

    members.push({
      adminId: String(admin._id),
      name: admin.Name,
      email: admin.Email,
      phone: admin.Phone || '',
      accountType: membership.Account_type,
      isOwner: membership.Account_type === OWNER_ACCOUNT_TYPE,
      roleId: membership.Role_ID ? String(membership.Role_ID) : null,
      roleName,
      isSelf: String(admin._id) === String(adminId)
    });
  }

  // Owner first, then by name.
  members.sort((a, b) => {
    if (a.isOwner !== b.isOwner) {
      return a.isOwner ? -1 : 1;
    }
    return String(a.name || '').localeCompare(String(b.name || ''));
  });

  return members;
};

// Assign / clear a member's role. Owners have no role and cannot be re-roled.
const changeMemberRole = async (adminId, lmsId, memberAdminId, roleId) => {
  await requirePermission(adminId, lmsId, 'manage_roles');

  const member = await findAdminById(memberAdminId);
  if (!member) {
    throw createError(404, 'Member was not found');
  }
  const membership = membershipFor(member, lmsId);
  if (!membership) {
    throw createError(404, 'This account is not a member of this LMS');
  }
  if (membership.Account_type === OWNER_ACCOUNT_TYPE) {
    throw createError(400, "The owner's role cannot be changed — transfer ownership instead");
  }

  let roleName = null;
  if (roleId) {
    const role = await findRoleById(roleId);
    if (!role || String(role.LMS_ID) !== String(lmsId)) {
      throw createError(400, 'The selected role does not belong to this LMS');
    }
    roleName = role.Role_Name;
  }

  await updateMembership(memberAdminId, lmsId, { Role_ID: roleId || null });

  // Notify the member their role/permissions changed (Decision 42 — D31).
  await notify({
    recipientAdminId: member._id,
    lmsId,
    type: 'role_changed',
    title: 'Your role changed',
    message: roleName
      ? `Your role in ${await lmsNameOf(lmsId)} was changed to ${roleName}.`
      : `Your role in ${await lmsNameOf(lmsId)} was cleared.`,
    data: { lmsId, roleId: roleId || null, roleName, link: '/dashboard' }
  });

  return { ok: true };
};

// Remove a member. The owner can never be removed (last-owner protection).
const removeMember = async (adminId, lmsId, memberAdminId) => {
  await requirePermission(adminId, lmsId, 'manage_roles');

  const member = await findAdminById(memberAdminId);
  if (!member) {
    throw createError(404, 'Member was not found');
  }
  const membership = membershipFor(member, lmsId);
  if (!membership) {
    throw createError(404, 'This account is not a member of this LMS');
  }
  if (membership.Account_type === OWNER_ACCOUNT_TYPE) {
    throw createError(409, 'The owner cannot be removed — transfer ownership first');
  }

  await removeMembership(memberAdminId, lmsId);

  await notify({
    recipientAdminId: member._id,
    lmsId,
    type: 'member_removed',
    title: 'Removed from an LMS',
    message: `You were removed from ${await lmsNameOf(lmsId)}.`,
    data: { lmsId }
  });

  return { ok: true };
};

// Owner initiates a transfer to an existing member (they must accept).
const initiateOwnershipTransfer = async (adminId, lmsId, targetAdminId) => {
  await requireOwner(adminId, lmsId);

  if (String(targetAdminId) === String(adminId)) {
    throw createError(400, 'You already own this LMS');
  }

  const target = await findAdminById(targetAdminId);
  if (!target) {
    throw createError(404, 'The chosen account was not found');
  }
  const targetMembership = membershipFor(target, lmsId);
  if (!targetMembership) {
    throw createError(400, 'You can only transfer ownership to an existing member');
  }

  const pending = await findPendingTransferForLms(lmsId);
  if (pending) {
    throw createError(409, 'A pending ownership transfer already exists for this LMS');
  }

  const inviter = await findAdminById(adminId);
  const lmsName = await lmsNameOf(lmsId);

  const invitation = await createInvitation({
    LMS_ID: lmsId,
    invitedEmail: target.Email || undefined,
    invitedPhone: target.Phone || undefined,
    invitedAdminId: target._id,
    invitedByAdminId: adminId,
    Role_ID: null,
    Account_type: OWNER_ACCOUNT_TYPE,
    type: 'ownership_transfer',
    status: 'pending',
    expires_at: computeExpiry()
  });

  await notify({
    recipientAdminId: target._id,
    lmsId,
    type: 'ownership_transfer',
    title: 'Ownership transfer offered',
    message: `${inviter ? inviter.Name : 'The owner'} wants to make you the owner of ${lmsName}.`,
    data: { invitationId: invitation._id, lmsId, lmsName }
  });

  return { id: invitation._id, status: 'pending' };
};

const cancelOwnershipTransfer = async (adminId, lmsId) => {
  await requireOwner(adminId, lmsId);

  const pending = await findPendingTransferForLms(lmsId);
  if (!pending) {
    throw createError(404, 'There is no pending ownership transfer to cancel');
  }

  await updateInvitation(pending._id, { status: 'revoked', respondedAt: new Date() });
  return { ok: true };
};

/**
 * Atomic owner swap on transfer acceptance. Promotes the target to owner
 * FIRST, then demotes the former owner — so a mid-failure leaves two owners
 * (recoverable) rather than zero (orphaned). Standalone Mongo has no
 * multi-document transactions, hence the deliberate ordering.
 */
const applyOwnershipTransfer = async (invitation) => {
  const newOwnerId = invitation.invitedAdminId;
  const formerOwnerId = invitation.invitedByAdminId;
  const lmsId = invitation.LMS_ID;

  // Promote the new owner (role cleared — owners need no role).
  await updateMembership(newOwnerId, lmsId, {
    Account_type: OWNER_ACCOUNT_TYPE,
    Role_ID: null
  });

  // Demote the former owner to a role-less member (Decision 30 — confirmed scope).
  await updateMembership(formerOwnerId, lmsId, {
    Account_type: 'member',
    Role_ID: null
  });

  const newOwner = await findAdminById(newOwnerId);
  await notify({
    recipientAdminId: formerOwnerId,
    lmsId,
    type: 'ownership_transfer_accepted',
    title: 'Ownership transferred',
    message: `${newOwner ? newOwner.Name : 'The new owner'} accepted ownership of ${await lmsNameOf(lmsId)}. You are now a member.`,
    data: { lmsId }
  });
};

module.exports = {
  listTeamMembers,
  changeMemberRole,
  removeMember,
  initiateOwnershipTransfer,
  cancelOwnershipTransfer,
  applyOwnershipTransfer,
  countOwnersOfLms
};
