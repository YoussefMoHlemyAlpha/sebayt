/**
 * Unit tests for Feature 5 — Certificates (Decisions 27–29).
 *
 * Run with: node Backend/tests/certificates.test.js
 *
 * DB-free: exercises the pure certificate utilities — the public serial
 * generator (Decision 28) and the PDF renderer's QR + text field handling
 * (Decisions 28 / Certificate-ID resolution).
 */

const assert = require('assert');
const QRCode = require('qrcode');

const { generateSerial } = require('../utils/certificateSerial');
const { generateCertificatePdf, isQrField } = require('../utils/certificatePdf');

async function testSerial() {
  console.log('  ✓ generateSerial — format + uniqueness (Decision 28)');

  const serial = generateSerial();
  assert.match(serial, /^CERT-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/, 'serial has CERT-XXXX-XXXX-XXXX shape');
  // No ambiguous Crockford base32 chars (I, L, O, U).
  assert.ok(!/[ILOU]/.test(serial.replace('CERT-', '')), 'avoids ambiguous characters');

  const seen = new Set();
  for (let i = 0; i < 5000; i += 1) {
    seen.add(generateSerial());
  }
  assert.strictEqual(seen.size, 5000, '5000 serials are unique');
}

function testIsQrField() {
  console.log('  ✓ isQrField — recognises QR field keys');

  assert.ok(isQrField({ field_key: 'QR Code' }), '"QR Code" is a QR field');
  assert.ok(isQrField({ field_key: 'verificationqr' }), '"verificationqr" is a QR field');
  assert.ok(!isQrField({ field_key: 'Certificate ID' }), '"Certificate ID" is not a QR field');
  assert.ok(!isQrField({ field_key: 'Student Name' }), '"Student Name" is not a QR field');
}

async function testPdfRender() {
  console.log('  ✓ generateCertificatePdf — renders text + QR (Decision 28)');

  const template = {
    Dimensions: { width: 600, height: 400 },
    certificateFields: [
      { field_key: 'Student Name', x_position: 100, y_position: 100, font_size: 24, alignment: 'left' },
      { field_key: 'Certificate ID', x_position: 100, y_position: 200, font_size: 12, alignment: 'left' },
      { field_key: 'QR Code', x_position: 400, y_position: 250, font_size: 96, alignment: 'left' }
    ]
  };
  const serial = generateSerial();
  const values = { 'Student Name': 'Ada Lovelace', 'Certificate ID': serial };
  const qrPng = await QRCode.toBuffer(`http://school.localhost:3000/verify/${serial}`, { type: 'png' });
  const images = { 'QR Code': qrPng };

  const bytes = await generateCertificatePdf(template, values, images);
  assert.ok(bytes && bytes.length > 0, 'produced PDF bytes');
  // PDF magic header is "%PDF".
  assert.strictEqual(Buffer.from(bytes.slice(0, 4)).toString('utf8'), '%PDF', 'output is a PDF');

  // Renders fine even when the QR image is missing (QR field skipped, no throw).
  const bytesNoQr = await generateCertificatePdf(template, values, {});
  assert.ok(bytesNoQr.length > 0, 'renders without QR bytes');
}

async function run() {
  console.log('Feature 5 — Certificates tests');
  await testSerial();
  testIsQrField();
  await testPdfRender();
  console.log('All certificate tests passed ✅');
}

run().catch((error) => {
  console.error('❌ Test failed:', error);
  process.exit(1);
});
