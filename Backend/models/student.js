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
    password: String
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

const updateStudent = async (id, updates) => {
  return Student.findByIdAndUpdate(id, { $set: updates }, { new: true });
};

module.exports = {
  Student,
  createStudent,
  findStudentByEmail,
  findStudentByPhone,
  findStudentByEmailOrPhone,
  findStudentById,
  updateStudent
};
