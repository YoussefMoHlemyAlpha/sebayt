const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const enrollmentSchema = new Schema(
  {
    LMS_ID: ObjectId,
    Student_ID: ObjectId,
    Date_Of_Enrollment: Date,
    Monetization_Plan_ID: ObjectId,
    Expires_At: Date,
    asset_type: String,
    asset_id: ObjectId
  },
  { timestamps: true }
);

enrollmentSchema.index({ LMS_ID: 1 });

const Enrollment = mongoose.model('Enrollment', enrollmentSchema, 'enrollments');

const createEnrollment = async (data) => {
  return Enrollment.create(data);
};

const findEnrollmentsByLms = async (lmsId) => {
  return Enrollment.find({ LMS_ID: lmsId }).sort({ createdAt: -1 });
};

const findEnrollmentById = async (id) => {
  return Enrollment.findById(id);
};

const findEnrollmentsByStudent = async (lmsId, studentId) => {
  return Enrollment.find({ LMS_ID: lmsId, Student_ID: studentId }).sort({ createdAt: -1 });
};

const updateEnrollmentExpiresAt = async (id, expiresAt) => {
  return Enrollment.findByIdAndUpdate(id, { Expires_At: expiresAt }, { new: true });
};

const deleteEnrollmentsByStudent = async (lmsId, studentId) => {
  return Enrollment.deleteMany({ LMS_ID: lmsId, Student_ID: studentId });
};

// All enrollments a student holds for a specific monetization plan
// (used by refund to revoke the access granted by a given purchase).
const findEnrollmentsByPlan = async (lmsId, studentId, monetizationPlanId) => {
  return Enrollment.find({
    LMS_ID: lmsId,
    Student_ID: studentId,
    Monetization_Plan_ID: monetizationPlanId
  });
};

// Enrollments whose Expires_At falls within [from, to] — used by the access-expiry
// notification job (Feature 9) to find expiring-soon and just-expired enrollments.
const findEnrollmentsByExpiryRange = async (from, to) => {
  return Enrollment.find({
    Expires_At: { $ne: null, $gte: from, $lte: to }
  });
};

// Count enrollments granted directly by a specific asset (e.g. a Course) —
// used by the course delete-guard (Decision 19) to detect history.
const countEnrollmentsByAsset = async (lmsId, assetType, assetId) => {
  return Enrollment.countDocuments({ LMS_ID: lmsId, asset_type: assetType, asset_id: assetId });
};

// Force an enrollment to be expired (refund revocation). Setting Expires_At to a
// past date makes courseAccessService.isActive return false while keeping the
// enrollment + progress on record (audit-friendly).
const expireEnrollment = async (id) => {
  return Enrollment.findByIdAndUpdate(id, { Expires_At: new Date(Date.now() - 1000) }, { new: true });
};

// Deactivate (but retain) all of a student's enrollments — used by student
// erase (Decision 36): access stops, the rows stay for history/audit.
const deactivateEnrollmentsByStudent = async (lmsId, studentId) => {
  return Enrollment.updateMany(
    { LMS_ID: lmsId, Student_ID: studentId },
    { Expires_At: new Date(Date.now() - 1000) }
  );
};

module.exports = {
  Enrollment,
  createEnrollment,
  findEnrollmentsByLms,
  findEnrollmentById,
  findEnrollmentsByStudent,
  updateEnrollmentExpiresAt,
  deleteEnrollmentsByStudent,
  findEnrollmentsByPlan,
  findEnrollmentsByExpiryRange,
  countEnrollmentsByAsset,
  expireEnrollment,
  deactivateEnrollmentsByStudent
};
