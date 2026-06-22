const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const extensionRequestSchema = new Schema(
  {
    LMS_ID: ObjectId,
    Student_ID: ObjectId,
    Enrollment_ID: { type: ObjectId, ref: 'Enrollment' },
    message: String,
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'DISAPPROVED'],
      default: 'PENDING'
    },
    adminResponseNote: String,
    newExpiresAt: Date
  },
  { timestamps: true }
);

extensionRequestSchema.index({ LMS_ID: 1 });

const ExtensionRequest = mongoose.model(
  'ExtensionRequest',
  extensionRequestSchema,
  'extension_requests'
);

const createExtensionRequest = async (data) => {
  return ExtensionRequest.create(data);
};

const findExtensionRequestsByLms = async (lmsId) => {
  return ExtensionRequest.find({ LMS_ID: lmsId }).sort({ createdAt: -1 });
};

const findExtensionRequestsByStudent = async (lmsId, studentId) => {
  return ExtensionRequest.find({ LMS_ID: lmsId, Student_ID: studentId }).sort({ createdAt: -1 });
};

const findExtensionRequestById = async (id) => {
  return ExtensionRequest.findById(id);
};

const findPendingByEnrollment = async (enrollmentId) => {
  return ExtensionRequest.findOne({ Enrollment_ID: enrollmentId, status: 'PENDING' });
};

const findLatestByEnrollment = async (enrollmentId) => {
  return ExtensionRequest.findOne({ Enrollment_ID: enrollmentId }).sort({ createdAt: -1 });
};

const updateExtensionRequestStatus = async (id, updates) => {
  return ExtensionRequest.findByIdAndUpdate(id, updates, { new: true });
};

module.exports = {
  ExtensionRequest,
  createExtensionRequest,
  findExtensionRequestsByLms,
  findExtensionRequestsByStudent,
  findExtensionRequestById,
  findPendingByEnrollment,
  findLatestByEnrollment,
  updateExtensionRequestStatus
};
