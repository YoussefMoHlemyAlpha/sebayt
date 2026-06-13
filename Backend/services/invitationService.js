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
  updateInvitationStatus
} = require('../models/invitation');
const { markInvitationNotificationsRead } = require('../models/notification');
const { requirePermission } = require('./accessService');
const { notify } = require('./notificationService');
const { normalizeEmail, normalizePhone } = require('./adminService');

const isMemberOf = (admin, lmsId) => {
  return (admin.Membership || []).some(
    (membership) => String(membership.LMS_ID) === String(lmsId)
  );
};

const serializeInvitation = (invitation, extra = {}) => {
  const contact = invitation.invitedEmail || invitation.invitedPhone || '';

  return {
    id: invitation._id,
    lmsId: invitation.LMS_ID,
    invitedEmail: invitation.invitedEmail,
    invitedPhone: invitation.invitedPhone,
    contact,
    channel: invitation.invitedEmail ? 'email' : 'phone',
    roleId: invitation.Role_ID,
    accountType: invitation.Account_type,
    status: invitation.status,
    createdAt: invitation.createdAt,
    respondedAt: invitation.respondedAt,
    ...extra
  };
};

// Owner / manager invites an existing account to join an LMS with a role,
// addressed by either email or phone.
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

  if (!recipient) {
    throw createError(404, `No SEBAYT account exists with this ${email ? 'email' : 'phone'}`);
  }

  if (isMemberOf(recipient, lmsId)) {
    throw createError(409, 'This account is already a member of this LMS');
  }

  const existingPending = await findPendingInviteByContact(lmsId, { email, phone });

  if (existingPending) {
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
    invitedAdminId: recipient._id,
    invitedByAdminId: adminId,
    Role_ID: roleId || null,
    Account_type: 'member'
  });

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

  return serializeInvitation(invitation, { roleName: role ? role.Role_Name : null });
};

// Recipient accepts or declines an invitation addressed to them.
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

  if (action === 'accept') {
    await addMembership(adminId, {
      LMS_ID: invitation.LMS_ID,
      Account_type: invitation.Account_type || 'member',
      Role_ID: invitation.Role_ID || undefined
    });
  }

  const status = action === 'accept' ? 'accepted' : 'declined';
  const updated = await updateInvitationStatus(invitationId, status);
  await markInvitationNotificationsRead(invitation._id);

  // Let the inviter know the outcome.
  const recipient = await findAdminById(adminId);
  await notify({
    recipientAdminId: invitation.invitedByAdminId,
    lmsId: invitation.LMS_ID,
    type: status === 'accepted' ? 'invitation_accepted' : 'invitation_declined',
    title: status === 'accepted' ? 'Invitation accepted' : 'Invitation declined',
    message: `${recipient ? recipient.Name : invitation.invitedEmail} ${status} your invitation.`,
    data: { invitationId: invitation._id, lmsId: invitation.LMS_ID }
  });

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

module.exports = {
  serializeInvitation,
  sendInvitation,
  respondToInvitation,
  listSentInvitations
};
