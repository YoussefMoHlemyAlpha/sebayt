const createError = require('http-errors');
const {
  findAdminByEmail,
  findAdminByPhone,
  findAdminById,
  addMembership
} = require('../models/admin');
const { findRoleById } = require('../models/lmsRole');
const { findLmsConfigurationsByIds } = require('../models/lmsConfiguration');
const {
  createInvitation,
  findInvitationById,
  findInvitationsByLms,
  findPendingInviteByContact,
  updateInvitationStatus,
  updateInvitation
} = require('../models/invitation');
const { markInvitationNotificationsRead } = require('../models/notification');
const { requirePermission } = require('./accessService');
const { notify } = require('./notificationService');
const { normalizeEmail, normalizePhone } = require('./adminService');
const { applyOwnershipTransfer } = require('./teamService');

const INVITE_TTL_DAYS = 14;
const computeExpiry = () => new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);
const isExpired = (invitation) =>
  invitation.status === 'pending' &&
  invitation.expires_at &&
  new Date(invitation.expires_at).getTime() < Date.now();

const isMemberOf = (admin, lmsId) => {
  return (admin.Membership || []).some(
    (membership) => String(membership.LMS_ID) === String(lmsId)
  );
};

const serializeInvitation = (invitation, extra = {}) => {
  const contact = invitation.invitedEmail || invitation.invitedPhone || '';
  // Reflect lazy expiry in the reported status.
  const status = isExpired(invitation) ? 'expired' : invitation.status;

  return {
    id: invitation._id,
    lmsId: invitation.LMS_ID,
    invitedEmail: invitation.invitedEmail,
    invitedPhone: invitation.invitedPhone,
    contact,
    channel: invitation.invitedEmail ? 'email' : 'phone',
    roleId: invitation.Role_ID,
    accountType: invitation.Account_type,
    type: invitation.type || 'membership',
    status,
    pending: invitation.status === 'pending' && status === 'pending',
    expiresAt: invitation.expires_at,
    createdAt: invitation.createdAt,
    respondedAt: invitation.respondedAt,
    ...extra
  };
};

// Owner / manager invites anyone (by email or phone) to join an LMS with a
// role. If no account exists yet, the invite is stored pending and resolves
// when that person signs up (Decision 32).
const sendInvitation = async (adminId, payload) => {
  const data = payload || {};
  const lmsId = data.lmsId;
  const email = normalizeEmail(data.email);
  const phone = normalizePhone(data.phone);
  const roleId = data.roleId;

  if (!lmsId || (!email && !phone)) {
    throw createError(400, 'lmsId and an email or phone are required');
  }

  await requirePermission(adminId, lmsId, 'manage_roles');

  const inviter = await findAdminById(adminId);

  if (inviter && email && normalizeEmail(inviter.Email) === email) {
    throw createError(400, 'You cannot invite yourself');
  }

  if (inviter && phone && inviter.Phone && inviter.Phone === phone) {
    throw createError(400, 'You cannot invite yourself');
  }

  const recipient = email
    ? await findAdminByEmail(email)
    : await findAdminByPhone(phone);

  // Decision 32: a missing account is no longer a dead-end — store pending.
  if (recipient && isMemberOf(recipient, lmsId)) {
    throw createError(409, 'This account is already a member of this LMS');
  }

  const existingPending = await findPendingInviteByContact(lmsId, { email, phone });

  if (existingPending && !isExpired(existingPending)) {
    throw createError(409, 'A pending invitation already exists for this contact');
  }

  let role = null;

  if (roleId) {
    role = await findRoleById(roleId);

    if (!role || String(role.LMS_ID) !== String(lmsId)) {
      throw createError(400, 'The selected role does not belong to this LMS');
    }
  }

  const lmsList = await findLmsConfigurationsByIds([lmsId]);
  const lms = lmsList[0];

  const invitation = await createInvitation({
    LMS_ID: lmsId,
    invitedEmail: email || undefined,
    invitedPhone: phone || undefined,
    invitedAdminId: recipient ? recipient._id : null,
    invitedByAdminId: adminId,
    Role_ID: roleId || null,
    Account_type: 'member',
    type: 'membership',
    status: 'pending',
    expires_at: computeExpiry()
  });

  // Only notify if there is an account to receive it; otherwise it surfaces on signup.
  if (recipient) {
    await notify({
      recipientAdminId: recipient._id,
      lmsId,
      type: 'invitation',
      title: 'New LMS invitation',
      message: `${inviter ? inviter.Name : 'An admin'} invited you to join ${lms ? lms.LMS_Name : 'an LMS'}${role ? ` as ${role.Role_Name}` : ''}.`,
      data: {
        invitationId: invitation._id,
        lmsId,
        lmsName: lms ? lms.LMS_Name : null,
        roleId: roleId || null,
        roleName: role ? role.Role_Name : null,
        invitedByName: inviter ? inviter.Name : null
      }
    });
  }

  return serializeInvitation(invitation, {
    roleName: role ? role.Role_Name : null,
    accountExists: Boolean(recipient)
  });
};

// Recipient accepts or declines an invitation addressed to them. Handles both
// membership invites and ownership-transfer invites (Decision 30).
const respondToInvitation = async (adminId, invitationId, action) => {
  if (!['accept', 'decline'].includes(action)) {
    throw createError(400, 'action must be "accept" or "decline"');
  }

  const invitation = await findInvitationById(invitationId);

  if (!invitation) {
    throw createError(404, 'Invitation was not found');
  }

  if (String(invitation.invitedAdminId) !== String(adminId)) {
    throw createError(403, 'This invitation is not addressed to you');
  }

  if (invitation.status !== 'pending') {
    throw createError(409, 'This invitation has already been answered');
  }

  if (isExpired(invitation)) {
    await updateInvitation(invitationId, { status: 'expired' });
    throw createError(409, 'This invitation has expired');
  }

  const isTransfer = invitation.type === 'ownership_transfer';

  if (action === 'accept') {
    if (isTransfer) {
      await applyOwnershipTransfer(invitation);
    } else {
      await addMembership(adminId, {
        LMS_ID: invitation.LMS_ID,
        Account_type: invitation.Account_type || 'member',
        Role_ID: invitation.Role_ID || undefined
      });
    }
  }

  const status = action === 'accept' ? 'accepted' : 'declined';
  const updated = await updateInvitationStatus(invitationId, status);
  await markInvitationNotificationsRead(invitation._id);

  const recipient = await findAdminById(adminId);

  // Notify the initiator of the outcome. Transfer-accept already notified the
  // former owner inside applyOwnershipTransfer, so only handle the other cases.
  if (isTransfer) {
    if (status === 'declined') {
      await notify({
        recipientAdminId: invitation.invitedByAdminId,
        lmsId: invitation.LMS_ID,
        type: 'ownership_transfer_declined',
        title: 'Ownership transfer declined',
        message: `${recipient ? recipient.Name : 'The member'} declined the ownership transfer.`,
        data: { invitationId: invitation._id, lmsId: invitation.LMS_ID }
      });
    }
  } else {
    await notify({
      recipientAdminId: invitation.invitedByAdminId,
      lmsId: invitation.LMS_ID,
      type: status === 'accepted' ? 'invitation_accepted' : 'invitation_declined',
      title: status === 'accepted' ? 'Invitation accepted' : 'Invitation declined',
      message: `${recipient ? recipient.Name : invitation.invitedEmail} ${status} your invitation.`,
      data: { invitationId: invitation._id, lmsId: invitation.LMS_ID }
    });
  }

  return serializeInvitation(updated);
};

const listSentInvitations = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_roles');
  const invitations = await findInvitationsByLms(lmsId);

  return invitations.map((invitation) => serializeInvitation(invitation));
};

// Revoke a pending invitation (Decision 32).
const revokeInvitation = async (adminId, lmsId, invitationId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }
  await requirePermission(adminId, lmsId, 'manage_roles');

  const invitation = await findInvitationById(invitationId);
  if (!invitation || String(invitation.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Invitation was not found');
  }
  if (invitation.status !== 'pending') {
    throw createError(409, 'Only a pending invitation can be revoked');
  }

  const updated = await updateInvitation(invitationId, {
    status: 'revoked',
    respondedAt: new Date()
  });
  return serializeInvitation(updated);
};

// Resend a pending/expired invitation: reset its expiry and re-notify (Decision 32).
const resendInvitation = async (adminId, lmsId, invitationId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }
  await requirePermission(adminId, lmsId, 'manage_roles');

  const invitation = await findInvitationById(invitationId);
  if (!invitation || String(invitation.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Invitation was not found');
  }
  if (!['pending', 'expired'].includes(invitation.status) && !isExpired(invitation)) {
    throw createError(409, 'Only a pending or expired invitation can be resent');
  }

  const updated = await updateInvitation(invitationId, {
    status: 'pending',
    expires_at: computeExpiry()
  });

  if (updated.invitedAdminId) {
    const lmsList = await findLmsConfigurationsByIds([lmsId]);
    const lms = lmsList[0];
    await notify({
      recipientAdminId: updated.invitedAdminId,
      lmsId,
      type: 'invitation',
      title: 'Invitation reminder',
      message: `You have a pending invitation to join ${lms ? lms.LMS_Name : 'an LMS'}.`,
      data: { invitationId: updated._id, lmsId, lmsName: lms ? lms.LMS_Name : null }
    });
  }

  return serializeInvitation(updated);
};

module.exports = {
  serializeInvitation,
  sendInvitation,
  respondToInvitation,
  listSentInvitations,
  revokeInvitation,
  resendInvitation
};
