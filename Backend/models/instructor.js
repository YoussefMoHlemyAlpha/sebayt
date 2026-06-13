const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const instructorSchema = new Schema(
  {
    LMS_ID: ObjectId,
    instructorID: ObjectId,
    Name: String,
    Photo: String,
    Description: String
  },
  { timestamps: true }
);

module.exports = mongoose.model('Instructor', instructorSchema, 'instructors');
