const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const sectionPrerequisiteSchema = new Schema(
  {
    section_id: Number,
    Precentage_Of_Completion: Number
  },
  { _id: false }
);

const courseSectionSchema = new Schema(
  {
    Section_Title: String,
    Section_Type: String,
    Resource_ID: ObjectId,
    Section_Prerequisites: [sectionPrerequisiteSchema]
  },
  { _id: false }
);

const courseSchema = new Schema(
  {
    LMS_ID: { type: ObjectId, required: true },
    Title: String,
    Thumbnail: String,
    Date_added: Date,
    Description: String,
    Instructor_ID: ObjectId,
    Category_ID: ObjectId,
    Certificate_Template_ID: ObjectId,
    Prerequisites: [ObjectId],
    Sections: [courseSectionSchema]
  },
  { timestamps: true }
);

courseSchema.index({ LMS_ID: 1 });

const Course = mongoose.model('Course', courseSchema, 'courses');

const findCourseById = async (id) => {
  return Course.findById(id);
};

const findCoursesByLms = async (lmsId) => {
  return Course.find({ LMS_ID: lmsId });
};

module.exports = {
  Course,
  findCourseById,
  findCoursesByLms
};
