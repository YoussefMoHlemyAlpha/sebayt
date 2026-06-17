const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const instructorSchema = new Schema(
  {
    LMS_ID: { type: ObjectId, required: true },
    Name: { type: String, required: true },
    Photo: { type: String },
    Description: { type: String }
  },
  { timestamps: true }
);

const Instructor = mongoose.model('Instructor', instructorSchema, 'instructors');

const createInstructor = async (data) => {
  return Instructor.create(data);
};

const findInstructorsByLMS = async (lmsId) => {
  return Instructor.find({ LMS_ID: lmsId }).sort({ Name: 1 });
};

const findInstructorById = async (lmsId, instructorId) => {
  return Instructor.findOne({ _id: instructorId, LMS_ID: lmsId });
};

const updateInstructor = async (lmsId, instructorId, data) => {
  return Instructor.findOneAndUpdate({ _id: instructorId, LMS_ID: lmsId }, data, {
    new: true,
    runValidators: true
  });
};

const deleteInstructor = async (lmsId, instructorId) => {
  return Instructor.findOneAndDelete({ _id: instructorId, LMS_ID: lmsId });
};

module.exports = {
  Instructor,
  createInstructor,
  findInstructorsByLMS,
  findInstructorById,
  updateInstructor,
  deleteInstructor
};
