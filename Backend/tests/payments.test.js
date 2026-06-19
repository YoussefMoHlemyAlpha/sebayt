/**
 * Integration tests for Feature 8 — Payments Configuration (Decisions 38–40).
 *
 * Run with: node Backend/tests/payments.test.js
 *
 * In-memory MongoDB. Covers: ID-based gateway join (D40), active-gateway
 * resolution by id with name fallback (D38/40), the legacy backfill seeder,
 * and base-currency validation (D39).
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

// Sandbox so credential validation accepts any non-empty creds.
process.env.PAYMENT_SANDBOX_MODE = 'true';
// Deterministic AES-256 key (32 bytes hex) for credential encryption at rest.
process.env.CREDENTIAL_ENCRYPTION_KEY =
  process.env.CREDENTIAL_ENCRYPTION_KEY || '0'.repeat(64);

const { createAdmin, addMembership } = require('../models/admin');
const { LmsConfiguration } = require('../models/lmsConfiguration');
const { PaymentGateway } = require('../models/paymentGateway');
const { ClientPaymentGateway } = require('../models/clientPaymentGateway');
const {
  configureGateway,
  getActiveGatewaysForCheckout,
  resolveActiveGateway
} = require('../services/paymentGatewayService');
const { updateCurrencySettings, getCurrencySettings } = require('../services/lmsService');
const { seedGatewayIds } = require('../seeders/backfillGatewayIds.seeder');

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

const run = async () => {
  console.log('Feature 8 — Payments Configuration (integration)');
  await setup();
  try {
    const lmsId = new mongoose.Types.ObjectId();
    await LmsConfiguration.create({ LMS_ID: lmsId, LMS_Name: 'Pay Academy', subdomain: `p${Date.now()}` });
    const owner = await createAdmin({ Name: 'Owner', Email: `o${Date.now()}@x.com`, Password: 'x' });
    await addMembership(owner._id, { LMS_ID: lmsId, Account_type: 'owner' });

    const catalog = await PaymentGateway.create({
      Name: 'Stripe',
      Logo: 'https://logo/stripe.png',
      Required_Fields: [{ field_name: 'secret_key', field_type: 'secret' }]
    });

    // ── D40: configure stores the stable PaymentGateway_ID ──
    console.log('  ✓ configureGateway stores PaymentGateway_ID (Decision 40)');
    await configureGateway(owner._id, lmsId, {
      gatewayType: 'Stripe',
      credentials: { secret_key: 'sk_test_abc' }
    });
    const clientRow = await ClientPaymentGateway.findOne({ LMS_ID: lmsId });
    assert.ok(clientRow.PaymentGateway_ID, 'PaymentGateway_ID set');
    assert.strictEqual(String(clientRow.PaymentGateway_ID), String(catalog._id), 'links to catalog _id');

    // ── D38: storefront list carries id + name + logo ──
    console.log('  ✓ active-gateway list returns id + name + logo (Decision 38)');
    const list = await getActiveGatewaysForCheckout(lmsId);
    assert.strictEqual(list.length, 1);
    assert.strictEqual(list[0].id, String(clientRow._id));
    assert.strictEqual(list[0].name, 'Stripe');
    assert.strictEqual(list[0].logo, 'https://logo/stripe.png');

    // ── D40: resolve by id, fall back to name, reject unknown ──
    console.log('  ✓ resolveActiveGateway by id + name fallback (Decision 40)');
    const byId = await resolveActiveGateway(lmsId, { gatewayId: String(clientRow._id) });
    assert.strictEqual(String(byId._id), String(clientRow._id));
    const byName = await resolveActiveGateway(lmsId, { gatewayType: 'Stripe' });
    assert.strictEqual(String(byName._id), String(clientRow._id));
    await assert.rejects(
      () => resolveActiveGateway(lmsId, { gatewayId: new mongoose.Types.ObjectId().toString() }),
      /not available/i,
      'unknown gateway id rejected'
    );

    // ── D40: backfill seeder fills legacy rows ──
    console.log('  ✓ backfill seeder fills legacy rows (Decision 40)');
    const legacy = await ClientPaymentGateway.collection.insertOne({
      LMS_ID: lmsId,
      GatewayType: 'Stripe',
      isActive: false,
      credentials: 'enc'
    });
    const migrated = await seedGatewayIds();
    assert.ok(migrated >= 1, 'at least one row backfilled');
    const backfilled = await ClientPaymentGateway.findById(legacy.insertedId);
    assert.strictEqual(String(backfilled.PaymentGateway_ID), String(catalog._id), 'legacy row linked');

    // ── D39: base-currency validation ──
    console.log('  ✓ base currency validates + saves (Decision 39)');
    const saved = await updateCurrencySettings(owner._id, lmsId, { currency: 'eur' });
    assert.strictEqual(saved.currency, 'EUR', 'normalized + saved');
    const fetched = await getCurrencySettings(owner._id, lmsId);
    assert.strictEqual(fetched.currency, 'EUR');
    assert.ok(Array.isArray(fetched.supported) && fetched.supported.length > 0, 'supported list returned');
    await assert.rejects(
      () => updateCurrencySettings(owner._id, lmsId, { currency: 'XYZ' }),
      /unsupported currency/i,
      'invalid currency rejected'
    );

    console.log('All payments tests passed ✅');
  } finally {
    await teardown();
  }
};

run().catch(async (error) => {
  console.error('❌ Test failed:', error);
  await teardown();
  process.exit(1);
});
