/**
 * Unit tests for Feature 7 — Registration & Students (Decisions 34–35).
 *
 * Run with: node Backend/tests/registration.test.js
 *
 * DB-free: exercises the reserved-identity-key guard in
 * `normalizeRegistrationSettings` (Decision 34) and the missing-required
 * detection in `computeProfileCompletion` (Decision 35).
 */

const assert = require('assert');

const { normalizeRegistrationSettings, getSystemRegistrationFields } = require('../services/lmsService');
const { computeProfileCompletion } = require('../services/studentService');

// ── Decision 34 — identity is locked / reserved ──

function testSystemFields() {
  console.log('  ✓ system identity fields are exposed + locked (Decision 34)');
  const keys = getSystemRegistrationFields().map((f) => f.unique_key);
  assert.deepStrictEqual(keys, ['name', 'email', 'phone_number', 'password']);
}

function testReservedKeyGuard() {
  console.log('  ✓ custom fields cannot reuse identity keys (Decision 34)');

  for (const name of ['Email', 'password', 'Phone Number', 'phone', 'Name']) {
    assert.throws(
      () => normalizeRegistrationSettings([{ field_name: name, field_type: 'text' }]),
      /built-in identity field/i,
      `"${name}" must be rejected as reserved`
    );
  }

  // A normal custom field is accepted and slugified.
  const [field] = normalizeRegistrationSettings([
    { field_name: 'Company name', field_type: 'text', Required: true }
  ]);
  assert.strictEqual(field.unique_key, 'company_name');
  assert.strictEqual(field.Required, true);
}

// ── Decision 35 — profile completion ──

function testProfileCompletion() {
  console.log('  ✓ computeProfileCompletion flags missing required fields (Decision 35)');

  const lms = {
    regestiration_settings: [
      { unique_key: 'company', field_name: 'Company', field_type: 'text', Active: true, Required: true },
      { unique_key: 'bio', field_name: 'Bio', field_type: 'text', Active: true, Required: false },
      { unique_key: 'old', field_name: 'Old', field_type: 'text', Active: false, Required: true }
    ]
  };

  // Missing the required "company".
  const incomplete = computeProfileCompletion({ additional_fields: [] }, lms);
  assert.strictEqual(incomplete.complete, false);
  assert.deepStrictEqual(incomplete.missingRequiredFields, [{ uniqueKey: 'company', fieldName: 'Company' }]);

  // Required filled → complete (optional + inactive are ignored).
  const complete = computeProfileCompletion(
    { additional_fields: [{ unique_key: 'company', Value: 'Acme' }] },
    lms
  );
  assert.strictEqual(complete.complete, true);
  assert.deepStrictEqual(complete.missingRequiredFields, []);

  // Empty-array value (e.g. an unchecked checkbox) still counts as missing.
  const emptyArray = computeProfileCompletion(
    { additional_fields: [{ unique_key: 'company', Value: [] }] },
    lms
  );
  assert.strictEqual(emptyArray.complete, false);
}

function run() {
  console.log('Feature 7 — Registration & Students tests');
  testSystemFields();
  testReservedKeyGuard();
  testProfileCompletion();
  console.log('All registration tests passed ✅');
}

run();
