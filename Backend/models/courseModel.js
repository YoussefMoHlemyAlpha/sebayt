const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const sectionPrerequisiteSchema = new Schema(
  {
    section_id: { type: Number },
    Precentage_Of_Completion: { type: Number }
  },
  { _id: false }
);

const courseSectionSchema = new Schema(
  {
    Section_Title: { type: String, required: true },
    Section_Type: {
      type: String,
      enum: ['Video', 'Content', 'Quiz'],
      required: true
    },
    Resource_ID: { type: ObjectId },
    Section_Prerequisites: [sectionPrerequisiteSchema]
  },
  { _id: false }
);

const courseSchema = new Schema(
  {
    LMS_ID: { type: ObjectId, required: true },
    Title: { type: String, required: true },
    Thumbnail: { type: String },
    Date_added: { type: Date, default: Date.now },
    Description: { type: String },
    Instructor_ID: { type: ObjectId, ref: 'Instructor' },
    Category_ID: { type: ObjectId, ref: 'Category' },
    Certificate_Template_ID: { type: ObjectId, ref: 'CertificateTemplate' },
    Prerequisites: [{ type: ObjectId, ref: 'Course' }],
    Sections: [courseSectionSchema]
  },
  { timestamps: true }
);

const Course = mongoose.model('Course', courseSchema, 'courses');

const createCourse = async (data) => {
  return Course.create(data);
};

const findCoursesByLMS = async (lmsId) => {
  return Course.find({ LMS_ID: lmsId })
    .populate('Category_ID', 'Category_Name')
    .populate('Instructor_ID', 'Name')
    .sort({ Date_added: -1 });
};

const findCourseById = async (lmsId, courseId) => {
  return Course.findOne({ _id: courseId, LMS_ID: lmsId })
    .populate('Category_ID', 'Category_Name')
    .populate('Instructor_ID', 'Name')
    .populate('Certificate_Template_ID', 'Name');
};

const findCoursesByIds = async (lmsId, courseIds) => {
  return Course.find({ LMS_ID: lmsId, _id: { $in: courseIds } });
};

const updateCourse = async (lmsId, courseId, data) => {
  return Course.findOneAndUpdate({ _id: courseId, LMS_ID: lmsId }, data, {
    new: true,
    runValidators: true
  })
    .populate('Category_ID', 'Category_Name')
    .populate('Instructor_ID', 'Name')
    .populate('Certificate_Template_ID', 'Name');
};

const deleteCourse = async (lmsId, courseId) => {
  return Course.findOneAndDelete({ _id: courseId, LMS_ID: lmsId });
};

module.exports = {
  Course,
  createCourse,
  findCoursesByLMS,
  findCourseById,
  findCoursesByIds,
  updateCourse,
  deleteCourse
};
