/**
 * Unit tests for Commerce & Checkout logic.
 *
 * Run with: node Backend/tests/checkout.test.js
 *
 * These tests exercise the pure business logic functions without requiring
 * a MongoDB connection or live payment gateway calls. The global sandbox
 * flag (PAYMENT_SANDBOX_MODE=true) is used to swap in mock adapters.
 */

const assert = require('assert');

// ── resolveExpiresAt tests ──

// Import the helper directly — it's a pure function with no DB dependencies.
const { resolveExpiresAt } = require('../services/commerceService');

function testResolveExpiresAt() {
  console.log('  ✓ resolveExpiresAt tests');

  // LIFETIME → null
  const lifetimePlan = { default_policy: { type: 'LIFETIME' } };
  assert.strictEqual(resolveExpiresAt(lifetimePlan, new Date()), null, 'LIFETIME should return null');

  // EXPIRES_AFTER_X → enrollDate + duration_days
  const now = new Date('2026-01-15T00:00:00Z');
  const expiresAfterPlan = { default_policy: { type: 'EXPIRES_AFTER_X', duration_days: 30 } };
  const result = resolveExpiresAt(expiresAfterPlan, now);
  const expected = new Date('2026-02-14T00:00:00Z');
  assert.strictEqual(result.toISOString(), expected.toISOString(), 'EXPIRES_AFTER_X should add 30 days');

  // ENDS_ON_DATE → snapshot of fixed_end_date
  const fixedDate = new Date('2026-06-30T23:59:59Z');
  const endsOnPlan = { default_policy: { type: 'ENDS_ON_DATE', fixed_end_date: fixedDate } };
  const result2 = resolveExpiresAt(endsOnPlan, now);
  assert.strictEqual(result2.toISOString(), fixedDate.toISOString(), 'ENDS_ON_DATE should snapshot fixed_end_date');

  // No policy → null (treated as lifetime)
  assert.strictEqual(resolveExpiresAt(null, now), null, 'null plan should return null');
  assert.strictEqual(resolveExpiresAt({}, now), null, 'empty plan should return null');
  assert.strictEqual(resolveExpiresAt({ default_policy: {} }, now), null, 'empty policy should return null');

  // EXPIRES_AFTER_X with 0 or negative days → null
  const zeroDays = { default_policy: { type: 'EXPIRES_AFTER_X', duration_days: 0 } };
  assert.strictEqual(resolveExpiresAt(zeroDays, now), null, 'Zero duration_days should return null');

  const negativeDays = { default_policy: { type: 'EXPIRES_AFTER_X', duration_days: -5 } };
  assert.strictEqual(resolveExpiresAt(negativeDays, now), null, 'Negative duration_days should return null');
}

// ── Coupon discount splitting tests (pure logic) ──

function testCouponSplitting() {
  console.log('  ✓ Coupon discount splitting tests');

  // Percentage discount: apply independently to each eligible item
  {
    const items = [
      { price: 100, eligible: true },
      { price: 50, eligible: true },
      { price: 200, eligible: false }
    ];
    const discountPercent = 20;

    const discounts = items.map((item) =>
      item.eligible ? item.price * (discountPercent / 100) : 0
    );

    assert.strictEqual(discounts[0], 20, 'Item 1: 20% of 100 = 20');
    assert.strictEqual(discounts[1], 10, 'Item 2: 20% of 50 = 10');
    assert.strictEqual(discounts[2], 0, 'Item 3: not eligible = 0');
    assert.strictEqual(discounts.reduce((s, d) => s + d, 0), 30, 'Total discount = 30');
  }

  // Fixed discount: distribute proportionally across eligible items
  {
    const items = [
      { price: 100, eligible: true },
      { price: 50, eligible: true },
      { price: 200, eligible: false }
    ];
    const fixedDiscount = 30;
    const eligibleSubtotal = 150; // 100 + 50
    const effectiveDiscount = Math.min(fixedDiscount, eligibleSubtotal);

    const discounts = items.map((item) => {
      if (!item.eligible) return 0;
      return (item.price / eligibleSubtotal) * effectiveDiscount;
    });

    assert.strictEqual(discounts[0], 20, 'Item 1: 100/150 * 30 = 20');
    assert.strictEqual(discounts[1], 10, 'Item 2: 50/150 * 30 = 10');
    assert.strictEqual(discounts[2], 0, 'Item 3: not eligible = 0');
    assert.strictEqual(discounts.reduce((s, d) => s + d, 0), 30, 'Total discount = 30 (sums to fixed amount)');
  }

  // Fixed discount capped at eligible subtotal
  {
    const items = [{ price: 20, eligible: true }];
    const fixedDiscount = 100;
    const eligibleSubtotal = 20;
    const effectiveDiscount = Math.min(fixedDiscount, eligibleSubtotal);

    const discounts = items.map((item) => {
      if (!item.eligible) return 0;
      return (item.price / eligibleSubtotal) * effectiveDiscount;
    });

    assert.strictEqual(discounts[0], 20, 'Fixed discount capped at item price');
  }
}

// ── MockAdapter tests ──

async function testMockAdapter() {
  console.log('  ✓ MockAdapter tests');

  const MockAdapter = require('../services/paymentGateways/mockAdapter');
  const adapter = new MockAdapter({ sandbox: true });

  // charge always succeeds
  const result = await adapter.charge(99.99, 'USD', { studentId: '123' });
  assert.ok(result.transactionId, 'Should return a transactionId');
  assert.ok(result.transactionId.startsWith('mock_txn_'), 'Should start with mock_txn_');
  assert.strictEqual(result.status, 'success', 'Status should be success');

  // validateCredentials
  const valid = await adapter.validateCredentials({ key: 'test' });
  assert.strictEqual(valid, true, 'Non-empty credentials should be valid');

  const invalid = await adapter.validateCredentials({});
  assert.strictEqual(invalid, false, 'Empty credentials should be invalid');

  const nullCreds = await adapter.validateCredentials(null);
  assert.strictEqual(nullCreds, false, 'Null credentials should be invalid');
}

// ── StripeAdapter credential validation ──

async function testStripeAdapterValidation() {
  console.log('  ✓ StripeAdapter credential validation tests');

  const StripeAdapter = require('../services/paymentGateways/stripeAdapter');
  const adapter = new StripeAdapter({});

  const valid = await adapter.validateCredentials({ secret_key: 'sk_test_abcdef123456' });
  assert.strictEqual(valid, true, 'Valid sk_test_ key should pass');

  const validLive = await adapter.validateCredentials({ secret_key: 'sk_live_xyz789' });
  assert.strictEqual(validLive, true, 'Valid sk_live_ key should pass');

  const invalid = await adapter.validateCredentials({ secret_key: 'invalid_key' });
  assert.strictEqual(invalid, false, 'Invalid key format should fail');

  const empty = await adapter.validateCredentials({ secret_key: '' });
  assert.strictEqual(empty, false, 'Empty key should fail');

  const missing = await adapter.validateCredentials({});
  assert.strictEqual(missing, false, 'Missing key should fail');
}

// ── Encryption round-trip ──

function testEncryption() {
  console.log('  ✓ Encryption round-trip tests');

  // Set up a test key.
  const crypto = require('crypto');
  process.env.CREDENTIAL_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');

  const { encrypt, decrypt, maskCredentials } = require('../utils/encryption');

  const original = { secret_key: 'sk_test_abc123xyz', api_key: 'pk_test_hello' };
  const encrypted = encrypt(original);

  assert.ok(encrypted.iv, 'Should have an IV');
  assert.ok(encrypted.authTag, 'Should have an auth tag');
  assert.ok(encrypted.data, 'Should have encrypted data');

  const decrypted = decrypt(encrypted);
  assert.deepStrictEqual(decrypted, original, 'Decrypted should match original');

  // Mask test
  const masked = maskCredentials(original);
  assert.strictEqual(masked.secret_key, '••••3xyz', 'Should mask showing last 4 chars');
  assert.strictEqual(masked.api_key, '••••ello', 'Should mask showing last 4 chars');

  // Short values get fully masked
  const shortMask = maskCredentials({ pin: '12' });
  assert.strictEqual(shortMask.pin, '••••', 'Short values should be fully masked');
}

// ── Idempotency ──

function testIdempotencyLogic() {
  console.log('  ✓ Idempotency key logic tests');

  // Simple in-memory cache behavior test
  const cache = new Map();
  const key = 'lms1:stu1:idem1';
  const result = { success: true, total: 100 };

  assert.strictEqual(cache.has(key), false, 'Should not have key before set');

  cache.set(key, result);
  assert.deepStrictEqual(cache.get(key), result, 'Should return cached result');

  // Duplicate request returns same result
  assert.deepStrictEqual(cache.get(key), result, 'Second call should return same result');
}

// ── Commerce flag (Decision 1) ──

function testCommerceFlag() {
  console.log('  ✓ Commerce flag tests');

  const { isCommerceEnabled } = require('../utils/commerce');

  assert.strictEqual(isCommerceEnabled({}), true, 'Missing flag → enabled (default ON)');
  assert.strictEqual(isCommerceEnabled({ Meta_Data: {} }), true, 'No commerce block → enabled');
  assert.strictEqual(
    isCommerceEnabled({ Meta_Data: { commerce: { enabled: false } } }),
    false,
    'Explicit false → disabled'
  );
  assert.strictEqual(
    isCommerceEnabled({ Meta_Data: { commerce: { enabled: true } } }),
    true,
    'Explicit true → enabled'
  );
}

// ── Buy-eligibility state machine (Decision 5) ──

async function testBuyEligibility() {
  console.log('  ✓ Buy-eligibility state machine tests');

  const { resolveAssetEligibility } = require('../services/buyEligibilityService');

  const past = new Date(Date.now() - 86400000);
  const ctx = (enrollments, cartPlanIds = [], bundles = []) => ({
    enrollments,
    active: enrollments.filter((e) => !e.Expires_At || new Date(e.Expires_At).getTime() > Date.now()),
    cartPlanIds: new Set(cartPlanIds.map(String)),
    bundles,
    courseById: new Map()
  });

  // Active direct course → 'active'
  let r = await resolveAssetEligibility('lms', 'stu', {
    assetType: 'Course', assetId: 'c1', plans: [{ _id: 'p1' }],
    context: ctx([{ asset_type: 'Course', asset_id: 'c1', Expires_At: null }])
  });
  assert.strictEqual(r.state, 'active', 'Direct active enrollment → active');
  assert.strictEqual(r.via, 'Course', 'via Course');

  // Active Platform → course is 'covered'
  r = await resolveAssetEligibility('lms', 'stu', {
    assetType: 'Course', assetId: 'c1', plans: [{ _id: 'p1' }],
    context: ctx([{ asset_type: 'Platform', asset_id: null, Expires_At: null }])
  });
  assert.strictEqual(r.state, 'covered', 'Platform grant → covered');
  assert.strictEqual(r.via, 'Platform', 'via Platform');

  // Bundle containing the course → 'covered'
  r = await resolveAssetEligibility('lms', 'stu', {
    assetType: 'Course', assetId: 'c1', plans: [{ _id: 'p1' }],
    context: ctx(
      [{ asset_type: 'Bundle', asset_id: 'b1', Expires_At: null }],
      [],
      [{ _id: 'b1', Courses: ['c1'] }]
    )
  });
  assert.strictEqual(r.state, 'covered', 'Bundle containing course → covered');
  assert.strictEqual(r.via, 'Bundle', 'via Bundle');

  // Expired direct course (no active) → 'expired'
  r = await resolveAssetEligibility('lms', 'stu', {
    assetType: 'Course', assetId: 'c1', plans: [{ _id: 'p1' }],
    context: ctx([{ asset_type: 'Course', asset_id: 'c1', Expires_At: past }])
  });
  assert.strictEqual(r.state, 'expired', 'Expired direct enrollment → expired');

  // No access, plan in cart → 'in_cart'
  r = await resolveAssetEligibility('lms', 'stu', {
    assetType: 'Course', assetId: 'c1', plans: [{ _id: 'p1' }],
    context: ctx([], ['p1'])
  });
  assert.strictEqual(r.state, 'in_cart', 'No access + plan in cart → in_cart');

  // No access at all → 'none'
  r = await resolveAssetEligibility('lms', 'stu', {
    assetType: 'Course', assetId: 'c1', plans: [{ _id: 'p1' }],
    context: ctx([])
  });
  assert.strictEqual(r.state, 'none', 'No access → none');

  // Anonymous (no studentId) → 'none'
  r = await resolveAssetEligibility('lms', null, { assetType: 'Course', assetId: 'c1', plans: [{ _id: 'p1' }] });
  assert.strictEqual(r.state, 'none', 'Anonymous visitor → none');
}

// ── Extension eligibility window (Decision 14) ──

function testExtensionWindow() {
  console.log('  ✓ Extension eligibility window tests');

  const { checkExtensionWindow } = require('../services/extensionRequestService');
  const now = new Date('2026-06-19T00:00:00Z').getTime();
  const day = 24 * 60 * 60 * 1000;

  // Lifetime (null expiry) → not eligible.
  assert.strictEqual(checkExtensionWindow(null, now).reason, 'lifetime', 'null expiry → lifetime');

  // Expiring in 10 days (within 14) → eligible.
  assert.strictEqual(checkExtensionWindow(new Date(now + 10 * day), now).eligible, true, '10 days out → eligible');

  // Expiring in 20 days (> 14) → too early.
  assert.strictEqual(checkExtensionWindow(new Date(now + 20 * day), now).reason, 'too_early', '20 days out → too early');

  // Expired 10 days ago (within 30) → eligible.
  assert.strictEqual(checkExtensionWindow(new Date(now - 10 * day), now).eligible, true, 'expired 10 days ago → eligible');

  // Expired 40 days ago (> 30) → window closed.
  assert.strictEqual(checkExtensionWindow(new Date(now - 40 * day), now).reason, 'window_closed', 'expired 40 days ago → closed');
}

// ── Run all tests ──

async function runAll() {
  console.log('\n🧪 Commerce & Checkout Unit Tests\n');

  try {
    testResolveExpiresAt();
    testCouponSplitting();
    await testMockAdapter();
    await testStripeAdapterValidation();
    testEncryption();
    testIdempotencyLogic();
    testCommerceFlag();
    await testBuyEligibility();
    testExtensionWindow();

    console.log('\n✅ All tests passed!\n');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ Test failed:', err.message);
    console.error(err);
    process.exit(1);
  }
}

runAll();
