/**
 * Per-student, per-course progress.
 *
 * NOTE: This collection is an extension beyond `db_design` — it is required to
 * implement FR-07 (section-prerequisite unlocking via Percentage_Of_Completion)
 * and FR-22 (automatic certificate issuance on 100% completion). One document
 * per (LMS_ID, Student_ID, course_id); `sections` is keyed by the section's
 * stable `_id` (`section_id`), so progress survives section reorder/delete.
 */

const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const SECTION_STATUS = ['not_started', 'in_progress', 'completed'];

const sectionProgressSchema = new Schema(
  {
    section_id: { type: ObjectId, required: true },
    section_type: { type: String },
    status: { type: String, enum: SECTION_STATUS, default: 'not_started' },
    percent: { type: Number, default: 0 },
    quiz_submission_id: { type: ObjectId },
    score: { type: Number },
    completed_at: { type: Date }
  },
  { _id: false }
);

const courseProgressSchema = new Schema(
  {
    LMS_ID: { type: ObjectId, required: true },
    Student_ID: { type: ObjectId, required: true },
    course_id: { type: ObjectId, required: true },
    sections: [sectionProgressSchema],
    percent_complete: { type: Number, default: 0 },
    completed: { type: Boolean, default: false },
    completed_at: { type: Date }
  },
  { timestamps: true }
);

courseProgressSchema.index(
  { LMS_ID: 1, Student_ID: 1, course_id: 1 },
  { unique: true }
);

const CourseProgress = mongoose.model('CourseProgress', courseProgressSchema, 'course_progress');

const getOrCreateProgress = async (lmsId, studentId, courseId) => {
  const existing = await CourseProgress.findOne({
    LMS_ID: lmsId,
    Student_ID: studentId,
    course_id: courseId
  });

  if (existing) {
    return existing;
  }

  return CourseProgress.create({
    LMS_ID: lmsId,
    Student_ID: studentId,
    course_id: courseId,
    sections: []
  });
};

const findProgress = async (lmsId, studentId, courseId) => {
  return CourseProgress.findOne({ LMS_ID: lmsId, Student_ID: studentId, course_id: courseId });
};

const findProgressByStudent = async (lmsId, studentId) => {
  return CourseProgress.find({ LMS_ID: lmsId, Student_ID: studentId });
};

const saveProgress = async (progress) => {
  return progress.save();
};

// Purge a student's progress (Decision 36 erase).
const deleteProgressByStudent = async (lmsId, studentId) => {
  return CourseProgress.deleteMany({ LMS_ID: lmsId, Student_ID: studentId });
};

module.exports = {
  CourseProgress,
  SECTION_STATUS,
  getOrCreateProgress,
  findProgress,
  findProgressByStudent,
  deleteProgressByStudent,
  saveProgress
};
