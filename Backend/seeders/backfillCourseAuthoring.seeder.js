/**
 * Feature 3 migration — backfill course status + stable section ids.
 *
 * Idempotent. Uses the raw MongoDB driver (not Mongoose) so it can read the OLD
 * numeric `section_id` / `section_index` values without the new schema casting
 * them to ObjectId first. For every course it:
 *   1. sets `status: 'Published'` when missing (existing courses stay live);
 *   2. assigns a stable `_id` to any section that lacks one;
 *   3. rewrites each `Section_Prerequisites.section_id` from its array index to
 *      the referenced section's new `_id`;
 *   4. migrates `course_progress.sections[].section_index` and
 *      `quiz_submissions.section_index` to the matching `section_id`.
 */

const mongoose = require('mongoose');
const { Types } = mongoose;

const seedCourseAuthoring = async () => {
  const db = mongoose.connection.db;
  const courses = db.collection('courses');
  const progressCol = db.collection('course_progress');
  const submissionsCol = db.collection('quiz_submissions');

  const courseDocs = await courses.find({}).toArray();
  let migrated = 0;

  for (const course of courseDocs) {
    const update = {};
    let changed = false;

    if (!course.status) {
      update.status = 'Published';
      changed = true;
    }

    const sections = course.Sections || [];
    const indexToId = [];
    let sectionsChanged = false;

    sections.forEach((section, i) => {
      if (!section._id) {
        section._id = new Types.ObjectId();
        sectionsChanged = true;
      }
      indexToId[i] = section._id;
    });

    sections.forEach((section) => {
      (section.Section_Prerequisites || []).forEach((prereq) => {
        if (typeof prereq.section_id === 'number') {
          const mapped = indexToId[prereq.section_id];
          if (mapped) {
            prereq.section_id = mapped;
            sectionsChanged = true;
          }
        }
      });
    });

    if (sectionsChanged) {
      update.Sections = sections;
      changed = true;
    }

    if (changed) {
      await courses.updateOne({ _id: course._id }, { $set: update });
      migrated += 1;
    }

    // course_progress.sections[].section_index → section_id
    const progresses = await progressCol.find({ course_id: course._id }).toArray();
    for (const progress of progresses) {
      let prChanged = false;
      (progress.sections || []).forEach((ps) => {
        if (ps.section_id === undefined && typeof ps.section_index === 'number') {
          const mapped = indexToId[ps.section_index];
          if (mapped) {
            ps.section_id = mapped;
            delete ps.section_index;
            prChanged = true;
          }
        }
      });
      if (prChanged) {
        await progressCol.updateOne({ _id: progress._id }, { $set: { sections: progress.sections } });
      }
    }

    // quiz_submissions.section_index → section_id
    const subs = await submissionsCol
      .find({ course_id: course._id, section_index: { $exists: true } })
      .toArray();
    for (const sub of subs) {
      if (typeof sub.section_index === 'number') {
        const mapped = indexToId[sub.section_index];
        if (mapped) {
          await submissionsCol.updateOne(
            { _id: sub._id },
            { $set: { section_id: mapped }, $unset: { section_index: '' } }
          );
        }
      }
    }
  }

  return migrated;
};

module.exports = { seedCourseAuthoring };
