/**
 * Integration tests for Feature 6 — Roles & Team (RBAC), Decisions 30–32.
 *
 * Run with: node Backend/tests/rbacFlow.test.js
 *
 * Uses an in-memory MongoDB to exercise the real services end-to-end:
 *   - ownership transfer (atomic owner swap) + last-owner protection
 *   - role delete-when-assigned guard
 *   - invite-anyone pending flow + resolve-on-signup
 */

const assert = require('assert');
const mongoose = require('mongoose');

let MongoMemoryServer;
try {
  MongoMemoryServer = require('mongodb-memory-server').MongoMemoryServer;
} catch {
  console.error('❌ Missing devDependency. Run: npm install --save-dev mongodb-memory-server');
  process.exit(1);
}

const { Admin, createAdmin, findAdminById, addMembership } = require('../models/admin');
const { createRole } = require('../models/lmsRole');
const { LmsConfiguration } = require('../models/lmsConfiguration');
const {
  initiateOwnershipTransfer,
  removeMember,
  countOwnersOfLms
} = require('../services/teamService');
const { deleteLmsRole } = require('../services/roleService');
const { respondToInvitation, sendInvitation } = require('../services/invitationService');
const { signupAdminAccount } = require('../services/adminService');
const { findInvitationById } = require('../models/invitation');

let mongoServer;

const setup = async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
};

const teardown = async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
};

const membershipOf = (admin, lmsId) =>
  (admin.Membership || []).find((m) => String(m.LMS_ID) === String(lmsId));

const makeLms = async () => {
  const lms = await LmsConfiguration.create({ LMS_Name: 'Test Academy', LMS_Domain: `t${Date.now()}` });
  return lms.LMS_ID || lms._id;
};

// Decision 30 — ownership transfer swap + last-owner protection.
const testOwnershipTransfer = async () => {
  console.log('  ✓ ownership transfer performs an atomic swap (Decision 30)');
  const lmsId = await makeLms();

  const owner = await createAdmin({ Name: 'Owner', Email: `owner${Date.now()}@x.com`, Password: 'x' });
  const member = await createAdmin({ Name: 'Member', Email: `member${Date.now()}@x.com`, Password: 'x' });
  await addMembership(owner._id, { LMS_ID: lmsId, Account_type: 'owner' });
  await addMembership(member._id, { LMS_ID: lmsId, Account_type: 'member' });

  // Sole owner cannot be removed.
  await assert.rejects(
    () => removeMember(owner._id, lmsId, owner._id),
    /owner cannot be removed/i,
    'sole owner is protected from removal'
  );

  const { id: invitationId } = await initiateOwnershipTransfer(owner._id, lmsId, member._id);
  assert.ok(invitationId, 'transfer invitation created');

  // A second pending transfer is blocked.
  await assert.rejects(
    () => initiateOwnershipTransfer(owner._id, lmsId, member._id),
    /already exists/i,
    'one pending transfer at a time'
  );

  await respondToInvitation(member._id, invitationId, 'accept');

  const newOwner = await findAdminById(member._id);
  const formerOwner = await findAdminById(owner._id);
  assert.strictEqual(membershipOf(newOwner, lmsId).Account_type, 'owner', 'target promoted to owner');
  assert.strictEqual(membershipOf(formerOwner, lmsId).Account_type, 'member', 'initiator demoted to member');
  assert.strictEqual(membershipOf(formerOwner, lmsId).Role_ID, null, 'former owner has no role');
  assert.strictEqual(await countOwnersOfLms(lmsId), 1, 'exactly one owner after swap');
};

// Decision 31 — a role assigned to members cannot be deleted.
const testRoleDeleteGuard = async () => {
  console.log('  ✓ role delete is blocked while assigned (Decision 31)');
  const lmsId = await makeLms();

  const owner = await createAdmin({ Name: 'O2', Email: `o2_${Date.now()}@x.com`, Password: 'x' });
  await addMembership(owner._id, { LMS_ID: lmsId, Account_type: 'owner' });
  const role = await createRole({ LMS_ID: lmsId, Role_Name: 'Editor', Permissions: ['manage_courses'] });
  const roleId = role.Role_ID;

  const member = await createAdmin({ Name: 'M2', Email: `m2_${Date.now()}@x.com`, Password: 'x' });
  await addMembership(member._id, { LMS_ID: lmsId, Account_type: 'member', Role_ID: roleId });

  await assert.rejects(
    () => deleteLmsRole(owner._id, lmsId, roleId),
    /still assigned/i,
    'assigned role cannot be deleted'
  );

  // Remove the member, then deletion succeeds.
  await removeMember(owner._id, lmsId, member._id);
  const result = await deleteLmsRole(owner._id, lmsId, roleId);
  assert.ok(result.id, 'role deleted once unassigned');
};

// Decision 32 — invite an address with no account; resolve it on signup.
const testInvitePendingThenSignup = async () => {
  console.log('  ✓ invite-anyone stays pending and resolves on signup (Decision 32)');
  const lmsId = await makeLms();

  const owner = await createAdmin({ Name: 'O3', Email: `o3_${Date.now()}@x.com`, Password: 'x' });
  await addMembership(owner._id, { LMS_ID: lmsId, Account_type: 'owner' });

  const inviteeEmail = `newbie${Date.now()}@x.com`;
  const invite = await sendInvitation(owner._id, { lmsId, email: inviteeEmail });
  assert.strictEqual(invite.status, 'pending', 'invite stored pending (no 404)');
  assert.strictEqual(invite.accountExists, false, 'no account yet');

  // New person signs up → invite should bind to their account.
  const signup = await signupAdminAccount({
    admin: { name: 'Newbie', email: inviteeEmail, password: 'password123' }
  });
  assert.strictEqual(signup.pendingInvites, 1, 'signup surfaced the pending invite');

  const bound = await findInvitationById(invite.id);
  assert.strictEqual(String(bound.invitedAdminId), String(signup.admin.id), 'invite bound to new account');

  // They can now accept and become a member.
  await respondToInvitation(signup.admin.id, invite.id, 'accept');
  const joined = await findAdminById(signup.admin.id);
  assert.ok(membershipOf(joined, lmsId), 'membership added on accept');
};

const run = async () => {
  console.log('Feature 6 — RBAC flow (integration) tests');
  await setup();
  try {
    await testOwnershipTransfer();
    await testRoleDeleteGuard();
    await testInvitePendingThenSignup();
    console.log('All RBAC flow tests passed ✅');
  } finally {
    await teardown();
  }
};

run().catch(async (error) => {
  console.error('❌ Test failed:', error);
  await teardown();
  process.exit(1);
});
