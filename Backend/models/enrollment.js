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

module.exports = mongoose.model('Enrollment', enrollmentSchema, 'enrollments');
