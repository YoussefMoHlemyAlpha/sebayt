/**
 * Integration tests for Student Portal endpoints (§8.10).
 *
 * Run with: node Backend/tests/studentPortal.test.js
 *
 * Uses mongodb-memory-server for an ephemeral in-memory MongoDB instance.
 * Tests exercise the full HTTP layer (app → routes → services → models).
 *
 * PREREQUISITE: npm install --save-dev mongodb-memory-server supertest
 *   (Install once; these are devDependencies only.)
 */

const assert = require('assert');
const http = require('http');

// In-memory MongoDB setup
let MongoMemoryServer;
try {
  MongoMemoryServer = require('mongodb-memory-server').MongoMemoryServer;
} catch {
  console.error('❌ Missing devDependency. Run: npm install --save-dev mongodb-memory-server supertest');
  process.exit(1);
}

const mongoose = require('mongoose');

// Set env vars BEFORE loading app modules
process.env.PAYMENT_SANDBOX_MODE = 'true';
process.env.STUDENT_TOKEN_SECRET = 'test-student-secret';
process.env.AUTH_TOKEN_SECRET = 'test-admin-secret';
process.env.CREDENTIAL_ENCRYPTION_KEY = require('crypto').randomBytes(32).toString('hex');

const app = require('../app');
let supertest;
try {
  supertest = require('supertest');
} catch {
  console.error('❌ Missing devDependency. Run: npm install --save-dev supertest');
  process.exit(1);
}

let mongoServer;
let request;

// ── Test data ──

const TEST_DOMAIN = 'test-academy';
let testLmsId;
let studentToken;
let studentId;
let adminToken;
let adminId;
let monetizationPlanId;
let enrollmentId;

// ── Setup & Teardown ──

const setup = async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
  request = supertest(app);

  // Seed test data
  const { LmsConfiguration } = require('../models/lmsConfiguration');
  const lmsId = new mongoose.Types.ObjectId();
  await LmsConfiguration.create({
    _id: lmsId,
    LMS_ID: lmsId,
    subdomain: TEST_DOMAIN,
    LMS_Name: 'Test Academy',
    Currency: 'USD',
    regestiration_settings: [
      {
        field_name: 'Full Name',
        field_type: 'Text',
        multi_fields: [],
        Required: true,
        Active: true,
        Description: 'Your full name',
        unique_key: 'full_name',
        validation: { MinCharacterCount: 2, MaxCharacterCount: 100 }
      },
      {
        field_name: 'Age',
        field_type: 'Number',
        multi_fields: [],
        Required: false,
        Active: true,
        Description: 'Your age',
        unique_key: 'age',
        validation: { GreaterThan: 0, LessThan: 150, wholeNumber: true }
      },
      {
        field_name: 'Inactive Field',
        field_type: 'Text',
        multi_fields: [],
        Required: true,
        Active: false,
        unique_key: 'inactive',
        validation: null
      }
    ]
  });
  testLmsId = lmsId;

  // Create admin with membership for this LMS
  const bcrypt = require('bcrypt');
  const jwt = require('jsonwebtoken');
  const { Admin } = require('../models/admin');
  const adminDoc = await Admin.create({
    Name: 'Test Admin',
    Email: 'admin@test.com',
    Password: await bcrypt.hash('admin12345', 10),
    Membership: [{ LMS_ID: lmsId, Account_type: 'owner' }]
  });
  adminId = adminDoc._id;
  adminToken = jwt.sign({ sub: String(adminDoc._id) }, process.env.AUTH_TOKEN_SECRET, { expiresIn: '1h' });

  // Create a monetization plan for coupon/checkout tests
  const { MonetizationPlan } = require('../models/monetizationPlan');
  const { Course } = require('../models/courseModel');
  const course = await Course.create({
    LMS_ID: lmsId,
    Title: 'Checkout Test Course',
    status: 'Published',
    Sections: []
  });
  const plan = await MonetizationPlan.create({
    LMS_ID: lmsId,
    asset_type: 'Course',
    asset_id: course._id,
    monetization_type: 'ONE_TIME',
    price: 49.99,
    default_policy: {
      type: 'EXPIRES_AFTER_X',
      duration_days: 30,
      allow_extension_request: true
    }
  });
  monetizationPlanId = String(plan._id);

  // Create a coupon
  const { Coupon } = require('../models/coupon');
  await Coupon.create({
    LMS_ID: lmsId,
    coupon_name: 'SAVE20',
    coupon_type: 'percentage',
    discount_Value: 20,
    Monetization_plans_IDs: [plan._id],
    Minimum_Activation: 10
  });

  // Create a client payment gateway (active, mock)
  const { ClientPaymentGateway } = require('../models/clientPaymentGateway');
  const { encrypt } = require('../utils/encryption');
  await ClientPaymentGateway.create({
    LMS_ID: lmsId,
    GatewayType: 'Mock',
    isActive: true,
    credentials: encrypt({ key: 'test-key' })
  });
};

const teardown = async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
};

// ── Test cases ──

const testGetRegistrationFields = async () => {
  console.log('  ✓ GET /api/lms/:domain/registration-fields — success');
  const res = await request.get(`/api/lms/${TEST_DOMAIN}/registration-fields`);
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  assert.ok(Array.isArray(res.body.data));
  // Should only return active fields (2 active, 1 inactive)
  assert.strictEqual(res.body.data.length, 2);
  assert.strictEqual(res.body.data[0].uniqueKey, 'full_name');

  console.log('  ✓ GET /api/lms/:domain/registration-fields — unknown domain');
  const res2 = await request.get('/api/lms/nonexistent-domain/registration-fields');
  assert.strictEqual(res2.status, 404);
};

const testRegisterStudent = async () => {
  console.log('  ✓ POST /api/lms/:domain/register — success');
  const res = await request.post(`/api/lms/${TEST_DOMAIN}/register`).send({
    email: 'student@test.com',
    password: 'student12345',
    name: 'Test Student',
    phone_number: '+201001234567',
    additional_fields: [
      { unique_key: 'full_name', Value: 'Test Student', field_type: 'Text' },
      { unique_key: 'age', Value: 25, field_type: 'Number' }
    ]
  });
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.success, true);
  assert.ok(res.body.data.token, 'Should return a token');
  assert.ok(res.body.data.student.id, 'Should return student id');
  assert.strictEqual(res.body.data.student.email, 'student@test.com');
  // Password hash should NOT be in response
  assert.strictEqual(res.body.data.student.password, undefined);

  studentToken = res.body.data.token;
  studentId = res.body.data.student.id;

  console.log('  ✓ POST /api/lms/:domain/register — duplicate email');
  const res2 = await request.post(`/api/lms/${TEST_DOMAIN}/register`).send({
    email: 'student@test.com',
    password: 'another12345',
    name: 'Duplicate'
  });
  assert.strictEqual(res2.status, 409);

  console.log('  ✓ POST /api/lms/:domain/register — password too short');
  const res3 = await request.post(`/api/lms/${TEST_DOMAIN}/register`).send({
    email: 'new@test.com',
    password: '123',
    name: 'Short Pass'
  });
  assert.strictEqual(res3.status, 400);

  console.log('  ✓ POST /api/lms/:domain/register — validation failure');
  const res4 = await request.post(`/api/lms/${TEST_DOMAIN}/register`).send({
    email: 'valid@test.com',
    password: 'validpass123',
    name: 'Valid Name',
    additional_fields: [
      { unique_key: 'full_name', Value: 'A', field_type: 'Text' } // MinCharacterCount: 2 → fails
    ]
  });
  // The full_name is required and has MinCharacterCount: 2
  // 'A' has length 1 which fails MinCharacterCount
  assert.strictEqual(res4.status, 400);
  assert.ok(res4.body.validationErrors, 'Should include validation errors');
};

const testLoginStudent = async () => {
  console.log('  ✓ POST /api/lms/:domain/login — success with email');
  const res = await request.post(`/api/lms/${TEST_DOMAIN}/login`).send({
    email: 'student@test.com',
    password: 'student12345'
  });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  assert.ok(res.body.data.token);
  assert.strictEqual(res.body.data.student.email, 'student@test.com');

  console.log('  ✓ POST /api/lms/:domain/login — wrong password → 401 (not 404)');
  const res2 = await request.post(`/api/lms/${TEST_DOMAIN}/login`).send({
    email: 'student@test.com',
    password: 'wrongpassword'
  });
  assert.strictEqual(res2.status, 401);
  // Message should NOT reveal whether email exists
  assert.strictEqual(res2.body.message, 'Invalid credentials');

  console.log('  ✓ POST /api/lms/:domain/login — nonexistent email → 401 (not 404)');
  const res3 = await request.post(`/api/lms/${TEST_DOMAIN}/login`).send({
    email: 'nobody@test.com',
    password: 'whatever12345'
  });
  assert.strictEqual(res3.status, 401);
  assert.strictEqual(res3.body.message, 'Invalid credentials');

  console.log('  ✓ POST /api/lms/:domain/login — missing credentials');
  const res4 = await request.post(`/api/lms/${TEST_DOMAIN}/login`).send({});
  assert.strictEqual(res4.status, 400);
};

const testUpdateProfile = async () => {
  console.log('  ✓ GET /api/lms/:domain/students/me — success');
  const current = await request.get(`/api/lms/${TEST_DOMAIN}/students/me`)
    .set('Authorization', `Bearer ${studentToken}`);
  assert.strictEqual(current.status, 200);
  assert.strictEqual(current.body.data.email, 'student@test.com');
  assert.strictEqual(current.body.data.password, undefined);

  console.log('  ✓ GET /api/lms/:domain/students/me — no auth → 401');
  const unauthenticated = await request.get(`/api/lms/${TEST_DOMAIN}/students/me`);
  assert.strictEqual(unauthenticated.status, 401);

  console.log('  ✓ PATCH /api/lms/:domain/students/me — success');
  const res = await request.patch(`/api/lms/${TEST_DOMAIN}/students/me`)
    .set('Authorization', `Bearer ${studentToken}`)
    .send({ name: 'Updated Name' });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.data.name, 'Updated Name');

  console.log('  ✓ PATCH /api/lms/:domain/students/me — no auth → 401');
  const res2 = await request.patch(`/api/lms/${TEST_DOMAIN}/students/me`)
    .send({ name: 'No Auth' });
  assert.strictEqual(res2.status, 401);

  console.log('  ✓ PATCH /api/lms/:domain/students/me — empty body → 400');
  const res3 = await request.patch(`/api/lms/${TEST_DOMAIN}/students/me`)
    .set('Authorization', `Bearer ${studentToken}`)
    .send({});
  assert.strictEqual(res3.status, 400);
};

const testApplyCoupon = async () => {
  console.log('  ✓ POST /api/lms/:domain/cart/apply-coupon — success');
  const res = await request.post(`/api/lms/${TEST_DOMAIN}/cart/apply-coupon`).send({
    coupon_name: 'SAVE20',
    items: [{ monetizationPlanId }]
  });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.success, true);
  assert.strictEqual(res.body.data.couponName, 'SAVE20');
  assert.strictEqual(res.body.data.couponType, 'percentage');
  assert.ok(res.body.data.totalDiscount > 0, 'Should have a discount');
  assert.ok(res.body.data.newTotal < res.body.data.cartTotal, 'New total should be less');

  console.log('  ✓ POST /api/lms/:domain/cart/apply-coupon — coupon not found');
  const res2 = await request.post(`/api/lms/${TEST_DOMAIN}/cart/apply-coupon`).send({
    coupon_name: 'NONEXISTENT',
    items: [{ monetizationPlanId }]
  });
  assert.strictEqual(res2.status, 404);

  console.log('  ✓ POST /api/lms/:domain/cart/apply-coupon — empty cart');
  const res3 = await request.post(`/api/lms/${TEST_DOMAIN}/cart/apply-coupon`).send({
    coupon_name: 'SAVE20',
    items: []
  });
  assert.strictEqual(res3.status, 400);

  console.log('  ✓ POST /api/lms/:domain/cart/apply-coupon — missing coupon name');
  const res4 = await request.post(`/api/lms/${TEST_DOMAIN}/cart/apply-coupon`).send({
    items: [{ monetizationPlanId }]
  });
  assert.strictEqual(res4.status, 400);
};

const testCheckoutInitiate = async () => {
  console.log('  ✓ POST /api/lms/:domain/checkout/initiate — success (sandbox)');
  const res = await request.post(`/api/lms/${TEST_DOMAIN}/checkout/initiate`)
    .set('Authorization', `Bearer ${studentToken}`)
    .send({
      items: [{ monetizationPlanId }],
      gatewayType: 'Mock'
    });
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.success, true);
  assert.strictEqual(res.body.data.status, 'completed');
  assert.ok(res.body.data.gatewayTransactionId);
  assert.ok(res.body.data.enrollments.length > 0, 'Should have enrollments');

  enrollmentId = res.body.data.enrollments[0].id;

  console.log('  ✓ POST /api/lms/:domain/checkout/initiate — no auth → 401');
  const res2 = await request.post(`/api/lms/${TEST_DOMAIN}/checkout/initiate`)
    .send({ items: [{ monetizationPlanId }], gatewayType: 'Mock' });
  assert.strictEqual(res2.status, 401);

  console.log('  ✓ POST /api/lms/:domain/checkout/initiate — missing gatewayType');
  const res3 = await request.post(`/api/lms/${TEST_DOMAIN}/checkout/initiate`)
    .set('Authorization', `Bearer ${studentToken}`)
    .send({ items: [{ monetizationPlanId }] });
  assert.strictEqual(res3.status, 400);

  console.log('  ✓ POST /api/lms/:domain/checkout/initiate — empty cart');
  const res4 = await request.post(`/api/lms/${TEST_DOMAIN}/checkout/initiate`)
    .set('Authorization', `Bearer ${studentToken}`)
    .send({ items: [], gatewayType: 'Mock' });
  assert.strictEqual(res4.status, 400);
};

const testPaymentWebhook = async () => {
  console.log('  ✓ POST /api/lms/:domain/webhooks/payment/:gatewayType — success');
  const txnId = 'webhook_test_txn_' + Date.now();
  const res = await request.post(`/api/lms/${TEST_DOMAIN}/webhooks/payment/Mock`).send({
    gatewayTransactionId: txnId,
    studentId,
    status: 'success',
    items: [{ monetizationPlanId, amount: 49.99 }]
  });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.data.status, 'processed');

  console.log('  ✓ POST /api/lms/:domain/webhooks/payment/:gatewayType — idempotent retry');
  const res2 = await request.post(`/api/lms/${TEST_DOMAIN}/webhooks/payment/Mock`).send({
    gatewayTransactionId: txnId,
    studentId,
    status: 'success',
    items: [{ monetizationPlanId, amount: 49.99 }]
  });
  assert.strictEqual(res2.status, 200);
  assert.strictEqual(res2.body.data.status, 'already_processed');

  console.log('  ✓ POST /api/lms/:domain/webhooks/payment/:gatewayType — missing txn id');
  const res3 = await request.post(`/api/lms/${TEST_DOMAIN}/webhooks/payment/Mock`).send({
    status: 'success'
  });
  assert.strictEqual(res3.status, 400);

  console.log('  ✓ POST /api/lms/:domain/webhooks/payment/:gatewayType — failed payment ignored');
  const res4 = await request.post(`/api/lms/${TEST_DOMAIN}/webhooks/payment/Mock`).send({
    gatewayTransactionId: 'failed_txn_' + Date.now(),
    status: 'failed'
  });
  assert.strictEqual(res4.status, 200);
  assert.strictEqual(res4.body.data.status, 'ignored');
};

const testManualEnrollment = async () => {
  console.log('  ✓ POST /api/lms/:domain/enrollments/manual — success (admin)');
  const res = await request.post(`/api/lms/${TEST_DOMAIN}/enrollments/manual`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      studentId,
      asset_type: 'Platform',
      expiresAt: null
    });
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.success, true);

  console.log('  ✓ POST /api/lms/:domain/enrollments/manual — no admin auth → 401');
  const res2 = await request.post(`/api/lms/${TEST_DOMAIN}/enrollments/manual`)
    .send({ studentId, asset_type: 'Platform' });
  assert.strictEqual(res2.status, 401);
};

const testExtensionRequest = async () => {
  // First create an enrollment with an expiry date for testing
  const { Enrollment } = require('../models/enrollment');
  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + 10);
  const enrollment = await Enrollment.create({
    LMS_ID: testLmsId,
    Student_ID: studentId,
    Date_Of_Enrollment: new Date(),
    Monetization_Plan_ID: monetizationPlanId,
    asset_type: 'Course',
    asset_id: new mongoose.Types.ObjectId(),
    Expires_At: futureDate
  });

  console.log('  ✓ POST /api/lms/:domain/enrollments/:id/request-extension — success');
  const res = await request.post(`/api/lms/${TEST_DOMAIN}/enrollments/${enrollment._id}/request-extension`)
    .set('Authorization', `Bearer ${studentToken}`)
    .send({ message: 'Please extend my access' });
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.success, true);
  assert.strictEqual(res.body.data.status, 'PENDING');

  const requestId = res.body.data.id;

  console.log('  ✓ POST /api/lms/:domain/enrollments/:id/request-extension — duplicate pending');
  const res2 = await request.post(`/api/lms/${TEST_DOMAIN}/enrollments/${enrollment._id}/request-extension`)
    .set('Authorization', `Bearer ${studentToken}`)
    .send({ message: 'Second request' });
  assert.strictEqual(res2.status, 409);

  console.log('  ✓ PATCH /api/lms/:domain/enrollments/:id/extension-review — approve');
  const newDate = new Date();
  newDate.setDate(newDate.getDate() + 60);
  const res3 = await request.patch(`/api/lms/${TEST_DOMAIN}/enrollments/${requestId}/extension-review`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      action: 'APPROVE',
      newExpiresAt: newDate.toISOString(),
      adminResponseNote: 'Approved for good standing'
    });
  assert.strictEqual(res3.status, 200);
  assert.strictEqual(res3.body.data.status, 'APPROVED');

  console.log('  ✓ PATCH /api/lms/:domain/enrollments/:id/extension-review — already reviewed');
  const res4 = await request.patch(`/api/lms/${TEST_DOMAIN}/enrollments/${requestId}/extension-review`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ action: 'DISAPPROVE' });
  assert.strictEqual(res4.status, 409);
};

// ── Runner ──

async function runAll() {
  console.log('\n🧪 Student Portal Integration Tests\n');

  try {
    await setup();

    await testGetRegistrationFields();
    await testRegisterStudent();
    await testLoginStudent();
    await testUpdateProfile();
    await testApplyCoupon();
    await testCheckoutInitiate();
    await testPaymentWebhook();
    await testManualEnrollment();
    await testExtensionRequest();

    console.log('\n✅ All integration tests passed!\n');
  } catch (err) {
    console.error('\n❌ Test failed:', err.message);
    console.error(err);
    process.exit(1);
  } finally {
    await teardown();
  }
}

runAll();
