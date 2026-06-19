/**
 * Integration test for Feature 7 — Decision 36 (student erase / anonymize).
 *
 * Run with: node Backend/tests/studentErase.test.js
 *
 * Uses an in-memory MongoDB to verify the real erase pipeline: PII scrubbed +
 * identity unset, uploaded file purged, enrollments deactivated (retained),
 * quiz submissions + progress purged, transactions + certificate retained, and
 * the tombstone hidden from the admin roster.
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

const { createAdmin, addMembership } = require('../models/admin');
const { LmsConfiguration } = require('../models/lmsConfiguration');
const { createStudent, findStudentById, findStudentsByLMS } = require('../models/student');
const { createEnrollment, findEnrollmentsByStudent } = require('../models/enrollment');
const { createSubmission, findSubmissionsByStudentAndQuiz } = require('../models/quizSubmission');
const { createStudentTransactions, findTransactionsByStudent } = require('../models/studentTransaction');
const { createIssuedCertificate, findIssuedCertificatesByStudent } = require('../models/issuedCertificate');
const { getOrCreateProgress, findProgressByStudent } = require('../models/courseProgress');
const { deleteStudentForLms } = require('../services/adminStudentService');
const { UPLOADS_DIR } = require('../utils/upload');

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
  console.log('Feature 7 — student erase (integration)');
  await setup();
  try {
    const lms = await LmsConfiguration.create({ LMS_Name: 'Erase Academy', LMS_Domain: `e${Date.now()}` });
    const lmsId = lms.LMS_ID || lms._id;

    const owner = await createAdmin({ Name: 'Owner', Email: `owner${Date.now()}@x.com`, Password: 'x' });
    await addMembership(owner._id, { LMS_ID: lmsId, Account_type: 'owner' });

    // A real uploaded file referenced from the student's custom fields.
    const filename = `${Date.now()}-erase-test.txt`;
    const filePath = path.join(UPLOADS_DIR, filename);
    fs.writeFileSync(filePath, 'temp');

    const student = await createStudent({
      LMS_ID: lmsId,
      name: 'Jane Doe',
      email: `jane${Date.now()}@x.com`,
      phone_number: '+201000000000',
      password: 'hashed',
      additional_fields: [
        { unique_key: 'doc', Value: { url: `/uploads/${filename}`, name: 'doc.txt' }, field_type: 'fileupload' },
        { unique_key: 'bio', Value: 'hello', field_type: 'text' }
      ]
    });

    const courseId = new mongoose.Types.ObjectId();
    const quizId = new mongoose.Types.ObjectId();

    await createEnrollment({
      LMS_ID: lmsId,
      Student_ID: student._id,
      asset_type: 'Course',
      asset_id: courseId,
      Expires_At: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365)
    });
    await createSubmission({ LMS_ID: lmsId, StudentId: student._id, QuizID: quizId });
    await getOrCreateProgress(lmsId, student._id, courseId);
    await createStudentTransactions([
      { LMS_ID: lmsId, Student_ID: student._id, Amount: 49, Currency: 'USD', status: 'completed' }
    ]);
    await createIssuedCertificate({
      LMS_ID: lmsId,
      student_id: student._id,
      course_id: courseId,
      holder_name: 'Jane Doe',
      course_title: 'Test Course',
      serial: 'CERT-AAAA-BBBB-CCCC',
      status: 'issued'
    });

    // ── Erase ──
    const result = await deleteStudentForLms(owner._id, lmsId, student._id);
    assert.strictEqual(result.status, 'deleted', 'returns deleted status');

    const after = await findStudentById(student._id);
    console.log('  ✓ PII scrubbed + identity unset');
    assert.strictEqual(after.status, 'deleted');
    assert.strictEqual(after.name, 'Removed student');
    assert.ok(!after.email, 'email unset');
    assert.ok(!after.phone_number, 'phone unset');
    assert.ok(!after.password, 'password unset');
    assert.deepStrictEqual(after.additional_fields, [], 'custom fields cleared');

    console.log('  ✓ uploaded file purged');
    assert.ok(!fs.existsSync(filePath), 'file removed from disk');

    console.log('  ✓ enrollments deactivated but retained');
    const enrollments = await findEnrollmentsByStudent(lmsId, student._id);
    assert.strictEqual(enrollments.length, 1, 'enrollment retained');
    assert.ok(enrollments[0].Expires_At.getTime() < Date.now(), 'enrollment expired');

    console.log('  ✓ learning history purged');
    assert.strictEqual((await findSubmissionsByStudentAndQuiz(student._id, quizId)).length, 0, 'quiz submissions purged');
    assert.strictEqual((await findProgressByStudent(lmsId, student._id)).length, 0, 'progress purged');

    console.log('  ✓ financial + credential records retained');
    assert.strictEqual((await findTransactionsByStudent(lmsId, student._id)).length, 1, 'transaction retained');
    const certs = await findIssuedCertificatesByStudent(lmsId, student._id);
    assert.strictEqual(certs.length, 1, 'certificate retained');
    assert.strictEqual(certs[0].holder_name, 'Jane Doe', 'cert snapshot intact for verification');

    console.log('  ✓ tombstone hidden from admin roster');
    const roster = await findStudentsByLMS(lmsId);
    assert.strictEqual(roster.find((s) => String(s._id) === String(student._id)), undefined, 'erased student not listed');

    console.log('All student-erase tests passed ✅');
  } finally {
    await teardown();
  }
};

run().catch(async (error) => {
  console.error('❌ Test failed:', error);
  await teardown();
  process.exit(1);
});
