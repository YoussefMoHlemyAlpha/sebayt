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
    additional_fields: [additionalFieldSchema],
    phone_number: String,
    email: String,
    password: String
  },
  { timestamps: true }
);

module.exports = mongoose.model('Student', studentSchema, 'students');
