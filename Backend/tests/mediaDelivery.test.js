/**
 * Integration tests for Feature 10 — Media Library (Decisions 44–46).
 *
 * Run with: node Backend/tests/mediaDelivery.test.js
 *
 * In-memory MongoDB + temp files on disk. Covers: signed-URL round-trip + reject
 * tampered/expired (D44), delivery asset resolution (D44), the access-checked
 * signed URL minted by resolveSectionResource (D44), and the media delete
 * reference-guard (D46).
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

let MongoMemoryServer;
try {
  MongoMemoryServer = require('mongodb-memory-server').MongoMemoryServer;
} catch {
  console.error('❌ Missing devDependency. Run: npm install --save-dev mongodb-memory-server');
  process.exit(1);
}

const { signContentUrl, verifyContentSignature } = require('../utils/signedContentUrl');
const { PROTECTED_DIR, protectedExists } = require('../utils/storage');
const { resolveAsset } = require('../services/contentDeliveryService');
const { resolveSectionResource } = require('../services/learningService');
const { deleteMediaFileForLms } = require('../services/mediaFileService');
const { createMediaFile, findMediaFileById } = require('../models/mediaFileModel');
const { Course } = require('../models/courseModel');
const { createAdmin, addMembership } = require('../models/admin');
const { LmsConfiguration } = require('../models/lmsConfiguration');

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
  console.log('Feature 10 — Media Library (integration)');
  await setup();
  try {
    // ── D44: signed-URL round-trip ──
    const { url } = signContentUrl('media', '507f1f77bcf86cd799439011', 60);
    const parsed = new URL(`http://x${url}`);
    const exp = parsed.searchParams.get('exp');
    const sig = parsed.searchParams.get('sig');
    assert.ok(url.startsWith('/api/content/media/'), 'url targets the delivery route');
    assert.strictEqual(
      verifyContentSignature('media', '507f1f77bcf86cd799439011', exp, sig),
      true,
      'valid signature verifies'
    );
    assert.strictEqual(
      verifyContentSignature('media', '507f1f77bcf86cd799439011', exp, `${sig}00`),
      false,
      'tampered signature rejected'
    );
    assert.strictEqual(
      verifyContentSignature('media', '507f1f77bcf86cd799439011', Math.floor(Date.now() / 1000) - 10, sig),
      false,
      'expired signature rejected'
    );
    assert.strictEqual(
      verifyContentSignature('certificate', '507f1f77bcf86cd799439011', exp, sig),
      false,
      'signature is bound to its kind'
    );
    console.log('  ✓ signed-URL round-trip + tamper/expiry/kind rejection');

    const lmsId = new mongoose.Types.ObjectId();
    await LmsConfiguration.create({ LMS_ID: lmsId, LMS_Name: 'Media Academy', subdomain: `m${Date.now()}` });
    const owner = await createAdmin({ Name: 'Owner', Email: `o${Date.now()}@x.com`, Password: 'x' });
    await addMembership(owner._id, { LMS_ID: lmsId, Account_type: 'owner' });

    // A real protected file on disk so delivery resolution finds it.
    const filename = `${Date.now()}-clip.mp4`;
    fs.writeFileSync(path.join(PROTECTED_DIR, filename), Buffer.from('fake-bytes'));

    const media = await createMediaFile({
      LMS_ID: lmsId,
      Title: 'Intro clip',
      File_URL: filename, // bare protected key
      File_Type: 'Video',
      Size_MB: 0.01
    });

    // ── D44: delivery resolves a media asset to its on-disk key ──
    const asset = await resolveAsset('media', media._id);
    assert.strictEqual(asset.key, filename, 'resolveAsset returns the storage key');
    assert.strictEqual(protectedExists(asset.key), true, 'protected file exists on disk');
    console.log('  ✓ delivery resolves media asset to protected key');

    // ── D44: resolveSectionResource returns a signed URL, never /uploads ──
    const resource = await resolveSectionResource(lmsId, {
      Section_Type: 'Video',
      Resource_ID: media._id
    });
    assert.ok(resource.url.startsWith('/api/content/media/'), 'section resource URL is signed delivery URL');
    assert.ok(!resource.url.includes('/uploads/'), 'section resource URL is not a public path');
    console.log('  ✓ resolveSectionResource issues a signed URL (no /uploads)');

    // ── D46: delete blocked while a course section references the media ──
    await Course.create({
      LMS_ID: lmsId,
      Title: 'Course A',
      Sections: [{ Section_Title: 'Lesson 1', Section_Type: 'Video', Resource_ID: media._id }]
    });
    await assert.rejects(
      () => deleteMediaFileForLms(owner._id, lmsId, media._id),
      (err) => err.status === 409 && Array.isArray(err.usage) && err.usage[0].courseTitle === 'Course A',
      'referenced media delete is blocked with usage'
    );
    assert.ok(await findMediaFileById(lmsId, media._id), 'media still exists after blocked delete');
    console.log('  ✓ delete reference-guard blocks with usage (D46)');

    // ── D46: unreferenced media deletes + removes the file ──
    await Course.deleteMany({ LMS_ID: lmsId });
    const result = await deleteMediaFileForLms(owner._id, lmsId, media._id);
    assert.strictEqual(String(result.id), String(media._id), 'delete returns the id');
    assert.strictEqual(await findMediaFileById(lmsId, media._id), null, 'media row removed');
    assert.strictEqual(protectedExists(filename), false, 'underlying file removed from disk');
    console.log('  ✓ unreferenced media deletes + cleans up the file');

    console.log('\n✅ All Feature 10 media-library tests passed.');
  } finally {
    await teardown();
  }
};

run().catch((error) => {
  console.error('\n❌ Test failed:', error);
  teardown().finally(() => process.exit(1));
});
