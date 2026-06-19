const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

// Issuance lifecycle (Decision 29):
//   issued     — rendered and valid
//   pending    — generating / queued
//   failed     — render or write error (retryable)
//   revoked    — invalidated by an admin (verification reads Revoked)
//   superseded — replaced by a newer re-issued record (Decision 27)
const ISSUED_CERT_STATUSES = ['issued', 'pending', 'failed', 'revoked', 'superseded'];
// Statuses that count as a live, holder-facing certificate for idempotency.
const ACTIVE_STATUSES = ['issued', 'pending', 'failed'];

const issuedCertificateSchema = new Schema(
  {
    LMS_ID: ObjectId,
    certificate_Id: ObjectId, // reference to the source CertificateTemplate
    student_id: ObjectId,
    course_id: ObjectId,
    file_url: String,
    issued_at: Date,
    // Public, unguessable verification token (Decision 28).
    serial: { type: String, index: true },
    status: { type: String, enum: ISSUED_CERT_STATUSES, default: 'issued' },
    // Immutable snapshot of what was true at issuance (Decision 27).
    holder_name: String,
    course_title: String,
    instructor_name: String,
    verify_url: String,
    // Audit / lifecycle (Decision 29).
    issued_by: ObjectId, // admin who manually issued/re-issued; null = automatic
    error_message: String,
    revoked_at: Date,
    revoked_by: ObjectId,
    revoke_reason: String,
    superseded_by: ObjectId
  },
  { timestamps: true }
);

const IssuedCertificate = mongoose.model(
  'IssuedCertificate',
  issuedCertificateSchema,
  'issued_certificates'
);

const createIssuedCertificate = async (data) => {
  return IssuedCertificate.create(data);
};

const findIssuedCertificatesByStudent = async (lmsId, studentId) => {
  return IssuedCertificate.find({ LMS_ID: lmsId, student_id: studentId }).sort({ issued_at: -1 });
};

const findIssuedCertificateByStudentAndCourse = async (lmsId, studentId, courseId) => {
  return IssuedCertificate.findOne({ LMS_ID: lmsId, student_id: studentId, course_id: courseId });
};

// Idempotency guard: only a live cert (not revoked/superseded) blocks re-issue.
const findActiveIssuedCertByStudentAndCourse = async (lmsId, studentId, courseId) => {
  return IssuedCertificate.findOne({
    LMS_ID: lmsId,
    student_id: studentId,
    course_id: courseId,
    status: { $in: ACTIVE_STATUSES }
  }).sort({ issued_at: -1 });
};

const findIssuedCertificatesByLMS = async (lmsId) => {
  return IssuedCertificate.find({ LMS_ID: lmsId }).sort({ issued_at: -1 });
};

const findIssuedCertificateById = async (lmsId, id) => {
  return IssuedCertificate.findOne({ LMS_ID: lmsId, _id: id });
};

const findIssuedCertificateBySerial = async (lmsId, serial) => {
  return IssuedCertificate.findOne({ LMS_ID: lmsId, serial });
};

// Lookup by id only — used by the signed-URL delivery route (Decision 44),
// where the signature is the access grant.
const findIssuedCertificateByAnyId = async (id) => {
  return IssuedCertificate.findById(id);
};

// All issued certs whose PDF still points at a public /uploads path — used by
// the protected-storage migration seeder (Decision 44/45).
const findIssuedCertificatesWithPublicUrl = async () => {
  return IssuedCertificate.find({ file_url: /^\/uploads\// });
};

const updateIssuedCertificate = async (lmsId, id, patch) => {
  return IssuedCertificate.findOneAndUpdate({ LMS_ID: lmsId, _id: id }, patch, { new: true });
};

// Count certificates ever issued for a course — used by the course delete-guard.
const countIssuedCertificatesByCourse = async (lmsId, courseId) => {
  return IssuedCertificate.countDocuments({ LMS_ID: lmsId, course_id: courseId });
};

module.exports = IssuedCertificate;
module.exports.IssuedCertificate = IssuedCertificate;
module.exports.ISSUED_CERT_STATUSES = ISSUED_CERT_STATUSES;
module.exports.createIssuedCertificate = createIssuedCertificate;
module.exports.findIssuedCertificatesByStudent = findIssuedCertificatesByStudent;
module.exports.findIssuedCertificateByStudentAndCourse = findIssuedCertificateByStudentAndCourse;
module.exports.findActiveIssuedCertByStudentAndCourse = findActiveIssuedCertByStudentAndCourse;
module.exports.findIssuedCertificatesByLMS = findIssuedCertificatesByLMS;
module.exports.findIssuedCertificateById = findIssuedCertificateById;
module.exports.findIssuedCertificateByAnyId = findIssuedCertificateByAnyId;
module.exports.findIssuedCertificatesWithPublicUrl = findIssuedCertificatesWithPublicUrl;
module.exports.findIssuedCertificateBySerial = findIssuedCertificateBySerial;
module.exports.updateIssuedCertificate = updateIssuedCertificate;
module.exports.countIssuedCertificatesByCourse = countIssuedCertificatesByCourse;
