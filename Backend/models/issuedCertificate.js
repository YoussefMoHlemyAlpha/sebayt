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

const findIssuedCertificatesByLMS = async (lmsId) => {
  return IssuedCertificate.find({ LMS_ID: lmsId }).sort({ issued_at: -1 });
};

module.exports = IssuedCertificate;
module.exports.IssuedCertificate = IssuedCertificate;
module.exports.createIssuedCertificate = createIssuedCertificate;
module.exports.findIssuedCertificatesByStudent = findIssuedCertificatesByStudent;
module.exports.findIssuedCertificateByStudentAndCourse = findIssuedCertificateByStudentAndCourse;
module.exports.findIssuedCertificatesByLMS = findIssuedCertificatesByLMS;
