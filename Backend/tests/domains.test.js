/**
 * Integration tests for Feature 11 — Domains (Decisions 47–49).
 *
 * Run with: node Backend/tests/domains.test.js
 *
 * In-memory MongoDB. Covers: multi-match resolver (subdomain / verified custom /
 * in-grace previous), subdomain availability + validation, change-with-grace,
 * custom-domain add (uniqueness) + sandbox verify, and the migration backfill.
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

process.env.DOMAIN_VERIFY_SANDBOX = 'true';
process.env.STOREFRONT_BASE_DOMAIN = 'localhost';

const { LmsConfiguration, resolveDomainMatch, findLmsConfigurationByDomain } =
  require('../models/lmsConfiguration');
const {
  checkSubdomainAvailability,
  changeSubdomain,
  addCustomDomain,
  verifyCustomDomain,
  removeCustomDomain,
  listDomains
} = require('../services/domainService');
const { createLmsForAdmin } = require('../services/lmsService');
const { createAdmin } = require('../models/admin');
const { seedDomains } = require('../seeders/migrateDomains.seeder');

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
  console.log('Feature 11 — Domains (integration)');
  await setup();
  try {
    const owner = await createAdmin({ Name: 'Owner', Email: `o${Date.now()}@x.com`, Password: 'x' });

    // Create an LMS through the real service (writes `subdomain`).
    const lms = await createLmsForAdmin(owner._id, { name: 'Acme Academy', domain: 'acme' });
    const lmsId = lms.id;
    assert.strictEqual(lms.subdomain, 'acme', 'created with subdomain');

    // ── Resolver: subdomain ──
    const bySub = await resolveDomainMatch('acme');
    assert.ok(bySub.lms && bySub.via === 'subdomain', 'resolves by subdomain');
    console.log('  ✓ resolver matches by subdomain');

    // ── Subdomain availability + validation (D48) ──
    assert.strictEqual((await checkSubdomainAvailability('acme')).reason, 'taken', 'own subdomain is taken');
    assert.strictEqual((await checkSubdomainAvailability('api')).reason, 'reserved', 'reserved label blocked');
    assert.strictEqual((await checkSubdomainAvailability('ab')).reason, 'invalid', 'too short is invalid');
    assert.strictEqual((await checkSubdomainAvailability('a'.repeat(64))).reason, 'invalid', 'too long is invalid');
    assert.strictEqual((await checkSubdomainAvailability('fresh-school')).available, true, 'free label available');
    console.log('  ✓ subdomain availability + validation');

    // ── Change subdomain with grace (D48) ──
    await changeSubdomain(owner._id, lmsId, 'acme-academy');
    const byNew = await resolveDomainMatch('acme-academy');
    assert.strictEqual(byNew.via, 'subdomain', 'new subdomain resolves');
    const byOld = await resolveDomainMatch('acme');
    assert.strictEqual(byOld.via, 'previous', 'old subdomain still resolves within grace');
    assert.ok(byOld.lms, 'old subdomain maps to the same tenant');
    console.log('  ✓ change-subdomain parks old one as in-grace redirect');

    // Expire the grace window → old subdomain no longer resolves.
    await LmsConfiguration.updateOne(
      { subdomain: 'acme-academy' },
      { $set: { 'previousSubdomains.0.expiresAt': new Date(Date.now() - 1000) } }
    );
    assert.strictEqual(await findLmsConfigurationByDomain('acme'), null, 'expired previous subdomain stops resolving');
    console.log('  ✓ expired previous subdomain stops resolving');

    // ── Custom domains (D47/D49) ──
    const added = await addCustomDomain(owner._id, lmsId, 'https://learn.acme.com/');
    assert.strictEqual(added.domain, 'learn.acme.com', 'normalized custom domain');
    assert.strictEqual(added.status, 'pending', 'starts pending');
    assert.ok(added.dnsRecords.some((r) => r.type === 'TXT'), 'returns a TXT record to set');

    // Unverified custom domain must NOT resolve a tenant.
    assert.strictEqual(await findLmsConfigurationByDomain('learn.acme.com'), null, 'pending custom domain does not resolve');

    // Another tenant cannot claim the same custom domain.
    const owner2 = await createLmsForAdmin(owner._id, { name: 'Other', domain: 'other-school' });
    await assert.rejects(
      () => addCustomDomain(owner._id, owner2.id, 'learn.acme.com'),
      (err) => err.status === 409,
      'duplicate custom domain rejected'
    );
    console.log('  ✓ custom domain add: normalize, pending, global uniqueness');

    // Verify (sandbox) → resolves.
    const verified = await verifyCustomDomain(owner._id, lmsId, 'learn.acme.com');
    assert.strictEqual(verified.status, 'verified', 'sandbox verify marks verified');
    const byCustom = await resolveDomainMatch('learn.acme.com');
    assert.strictEqual(byCustom.via, 'custom', 'verified custom domain resolves');
    console.log('  ✓ sandbox verify activates custom-domain resolution');

    // Remove.
    const afterRemove = await removeCustomDomain(owner._id, lmsId, 'learn.acme.com');
    assert.strictEqual(afterRemove.customDomains.length, 0, 'custom domain removed');
    assert.strictEqual(await findLmsConfigurationByDomain('learn.acme.com'), null, 'removed domain no longer resolves');
    console.log('  ✓ remove custom domain');

    // listDomains payload shape.
    const payload = await listDomains(owner._id, lmsId);
    assert.strictEqual(payload.subdomain, 'acme-academy', 'listDomains returns canonical subdomain');
    assert.strictEqual(payload.canonicalHost, 'acme-academy.localhost', 'builds canonical host');
    console.log('  ✓ listDomains payload');

    // ── Migration backfill (legacy LMS_Domain → subdomain) ──
    const legacyId = new mongoose.Types.ObjectId();
    await mongoose.connection.db.collection('lms_configurations').insertOne({
      _id: legacyId,
      LMS_ID: legacyId,
      LMS_Domain: 'legacy-school',
      LMS_Name: 'Legacy'
    });
    const migrated = await seedDomains();
    assert.ok(migrated >= 1, 'migration moved at least the legacy row');
    const legacyDoc = await mongoose.connection.db
      .collection('lms_configurations')
      .findOne({ _id: legacyId });
    assert.strictEqual(legacyDoc.subdomain, 'legacy-school', 'subdomain backfilled');
    assert.strictEqual(legacyDoc.LMS_Domain, undefined, 'legacy field unset');
    assert.ok(await findLmsConfigurationByDomain('legacy-school'), 'migrated tenant resolves');
    console.log('  ✓ migration backfills subdomain + unsets LMS_Domain');

    console.log('\n✅ All Feature 11 domain tests passed.');
  } finally {
    await teardown();
  }
};

run().catch((error) => {
  console.error('\n❌ Test failed:', error);
  teardown().finally(() => process.exit(1));
});
