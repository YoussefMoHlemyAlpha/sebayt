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

module.exports = {
  Enrollment,
  createEnrollment,
  findEnrollmentsByLms,
  findEnrollmentById,
  findEnrollmentsByStudent,
  updateEnrollmentExpiresAt,
  deleteEnrollmentsByStudent
};
