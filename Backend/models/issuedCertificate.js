const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const issuedCertificateSchema = new Schema(
  {
    LMS_ID: ObjectId,
    certificate_Id: ObjectId,
    student_id: ObjectId,
    course_id: ObjectId,
    file_url: String,
    issued_at: Date
  },
  { timestamps: true }
);

module.exports = mongoose.model('IssuedCertificate', issuedCertificateSchema, 'issued_certificates');
