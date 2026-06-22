const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

// section_id references a sibling section's stable _id (Feature 3 — moved off the
// fragile array-index keying so reordering/deleting sections cannot corrupt links).
const sectionPrerequisiteSchema = new Schema(
  {
    section_id: { type: ObjectId },
    Precentage_Of_Completion: { type: Number }
  },
  { _id: false }
);

// Sections now carry a stable _id (default ObjectId). The client may supply one
// for newly-authored sections so prerequisite references are stable within a
// single create payload.
const courseSectionSchema = new Schema({
  Section_Title: { type: String, required: true },
  Section_Type: {
    type: String,
    enum: ['Video', 'Content', 'Quiz'],
    required: true
  },
  Resource_ID: { type: ObjectId },
  Section_Prerequisites: [sectionPrerequisiteSchema]
});

const courseSchema = new Schema(
  {
    LMS_ID: { type: ObjectId, required: true },
    Title: { type: String, required: true },
    // Feature 3 (Decision 17) — course lifecycle. New courses start as Draft;
    // only Published courses appear on the storefront. Addition beyond db_design.
    status: {
      type: String,
      enum: ['Draft', 'Published', 'Archived'],
      default: 'Draft',
      index: true
    },
    Thumbnail: { type: String },
    Date_added: { type: Date, default: Date.now },
    // Storefront publication date. Older published courses fall back to
    // Date_added until they are published again.
    Published_at: { type: Date },
    Description: { type: String },
    Instructor_ID: { type: ObjectId, ref: 'Instructor', default: null },
    Category_ID: { type: ObjectId, ref: 'Category', default: null },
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
    .populate('Instructor_ID', 'Name Photo Description')
    .sort({ Date_added: -1 });
};

// Storefront-facing: only Published courses are publicly visible (Decision 17).
const findPublishedCoursesByLMS = async (lmsId) => {
  return Course.find({ LMS_ID: lmsId, status: 'Published' })
    .populate('Category_ID', 'Category_Name')
    .populate('Instructor_ID', 'Name Photo Description')
    .sort({ Date_added: -1 });
};

const findCourseById = async (lmsId, courseId) => {
  return Course.findOne({ _id: courseId, LMS_ID: lmsId })
    .populate('Category_ID', 'Category_Name')
    .populate('Instructor_ID', 'Name Photo Description')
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
    .populate('Instructor_ID', 'Name Photo Description')
    .populate('Certificate_Template_ID', 'Name');
};

const deleteCourse = async (lmsId, courseId) => {
  return Course.findOneAndDelete({ _id: courseId, LMS_ID: lmsId });
};

// Courses with at least one section referencing the given resource (media or
// quiz) — used by the media delete reference-guard (Decision 46).
const findCoursesReferencingResource = async (lmsId, resourceId) => {
  return Course.find({ LMS_ID: lmsId, 'Sections.Resource_ID': resourceId });
};

module.exports = {
  Course,
  createCourse,
  findCoursesByLMS,
  findPublishedCoursesByLMS,
  findCourseById,
  findCoursesByIds,
  findCoursesReferencingResource,
  updateCourse,
  deleteCourse
};
