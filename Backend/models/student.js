const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;
const Mixed = Schema.Types.Mixed;

const additionalFieldSchema = new Schema(
  {
    unique_key: String,
    Value: Mixed,
    field_type: String
  },
  { _id: false }
);

const studentSchema = new Schema(
  {
    LMS_ID: ObjectId,
    student_id: String,
    name: String,
    additional_fields: [additionalFieldSchema],
    phone_number: String,
    email: String,
    password: String,
    status: {
      type: String,
      // 'deleted' = erased/anonymized tombstone (Decision 36).
      enum: ['active', 'suspended', 'deleted'],
      default: 'active'
    }
  },
  { timestamps: true }
);

// Prevent duplicate registrations per tenant.
studentSchema.index({ LMS_ID: 1, email: 1 }, { unique: true, sparse: true });
studentSchema.index({ LMS_ID: 1, phone_number: 1 }, { sparse: true });

const Student = mongoose.model('Student', studentSchema, 'students');

const createStudent = async (data) => {
  return Student.create(data);
};

const findStudentByEmail = async (lmsId, email) => {
  return Student.findOne({ LMS_ID: lmsId, email: String(email || '').toLowerCase().trim() });
};

const findStudentByPhone = async (lmsId, phone) => {
  return Student.findOne({ LMS_ID: lmsId, phone_number: String(phone || '').trim() });
};

const findStudentByEmailOrPhone = async (lmsId, identifier) => {
  const normalized = String(identifier || '').trim().toLowerCase();
  return Student.findOne({
    LMS_ID: lmsId,
    $or: [
      { email: normalized },
      { phone_number: normalized }
    ]
  });
};

const findStudentById = async (id) => {
  return Student.findById(id);
};

// Admin-side listing for a tenant, newest first, with optional text search
// across name / email / phone.
const findStudentsByLMS = async (lmsId, { search, includeDeleted = false } = {}) => {
  const query = { LMS_ID: lmsId };

  // Erased/anonymized tombstones are not manageable — hide them by default.
  if (!includeDeleted) {
    query.status = { $ne: 'deleted' };
  }

  if (search) {
    const term = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [{ name: term }, { email: term }, { phone_number: term }];
  }

  return Student.find(query).sort({ createdAt: -1 });
};

const updateStudent = async (id, updates) => {
  return Student.findByIdAndUpdate(id, { $set: updates }, { new: true });
};

// Erase/anonymize a student (Decision 36): scrub PII via $set and unset the
// identity fields so the email slot frees for a possible re-signup.
const anonymizeStudent = async (id, setFields) => {
  return Student.findByIdAndUpdate(
    id,
    { $set: setFields, $unset: { email: '', phone_number: '', password: '' } },
    { new: true }
  );
};

const deleteStudentById = async (id) => {
  return Student.findByIdAndDelete(id);
};

module.exports = {
  Student,
  createStudent,
  findStudentByEmail,
  findStudentByPhone,
  findStudentByEmailOrPhone,
  findStudentById,
  findStudentsByLMS,
  updateStudent,
  anonymizeStudent,
  deleteStudentById
};
