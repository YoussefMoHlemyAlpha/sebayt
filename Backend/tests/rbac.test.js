/**
 * Unit tests for Feature 6 — Roles & Team (RBAC) (Decisions 30–32).
 *
 * Run with: node Backend/tests/rbac.test.js
 *
 * DB-free: exercises the pure permission-resolution helpers (owner bypass /
 * role-scoped permissions) and the invitation serializer's lazy-expiry status
 * flip (Decision 32) — no MongoDB connection required.
 */

const assert = require('assert');

const {
  resolvePermissions,
  hasPermission,
  isValidPermissionKey,
  PERMISSION_KEYS,
  OWNER_ACCOUNT_TYPE
} = require('../config/permissions');
const { serializeInvitation } = require('../services/invitationService');

// ── Decision 30/31 — permission resolution & owner bypass ──

function testOwnerBypass() {
  console.log('  ✓ owner gets every permission (bypass)');

  const owner = { Account_type: OWNER_ACCOUNT_TYPE };
  assert.deepStrictEqual(resolvePermissions(owner, null).sort(), [...PERMISSION_KEYS].sort());
  assert.strictEqual(hasPermission(owner, null, 'manage_roles'), true);
  assert.strictEqual(hasPermission(owner, null, 'view_transactions'), true);
}

function testMemberPermissions() {
  console.log('  ✓ member is limited to their role permissions');

  const member = { Account_type: 'member' };
  const role = { Permissions: ['manage_courses', 'view_analytics'] };

  assert.deepStrictEqual(resolvePermissions(member, role), ['manage_courses', 'view_analytics']);
  assert.strictEqual(hasPermission(member, role, 'manage_courses'), true);
  assert.strictEqual(hasPermission(member, role, 'manage_roles'), false);

  // No role / no membership → nothing.
  assert.deepStrictEqual(resolvePermissions(member, null), []);
  assert.deepStrictEqual(resolvePermissions(null, null), []);
}

function testCatalogValidation() {
  console.log('  ✓ permission-key validation');

  assert.strictEqual(isValidPermissionKey('manage_roles'), true);
  assert.strictEqual(isValidPermissionKey('not_a_real_key'), false);
}

// ── Decision 32 — invitation lazy expiry + serialization ──

function testInviteExpiry() {
  console.log('  ✓ invitation status flips to expired past its deadline (Decision 32)');

  const base = {
    _id: 'i1',
    LMS_ID: 'l1',
    invitedEmail: 'a@b.com',
    Role_ID: 'r1',
    Account_type: 'member',
    type: 'membership',
    status: 'pending'
  };

  const past = serializeInvitation({ ...base, expires_at: new Date(Date.now() - 1000) });
  assert.strictEqual(past.status, 'expired', 'past-deadline pending → expired');
  assert.strictEqual(past.pending, false, 'expired invite is not actionable');

  const future = serializeInvitation({ ...base, expires_at: new Date(Date.now() + 60000) });
  assert.strictEqual(future.status, 'pending', 'future-deadline pending stays pending');
  assert.strictEqual(future.pending, true, 'live invite is actionable');

  // A non-pending invite is never re-labelled by expiry.
  const accepted = serializeInvitation({ ...base, status: 'accepted', expires_at: new Date(Date.now() - 1000) });
  assert.strictEqual(accepted.status, 'accepted', 'accepted stays accepted');

  // Type + default surfaced.
  const transfer = serializeInvitation({ ...base, type: 'ownership_transfer' });
  assert.strictEqual(transfer.type, 'ownership_transfer');
}

function run() {
  console.log('Feature 6 — Roles & Team (RBAC) tests');
  testOwnerBypass();
  testMemberPermissions();
  testCatalogValidation();
  testInviteExpiry();
  console.log('All RBAC tests passed ✅');
}

run();
