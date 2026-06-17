const createError = require('http-errors');
const mongoose = require('mongoose');
const {
  createCourse,
  findCoursesByLMS,
  findCourseById,
  findCoursesByIds,
  updateCourse,
  deleteCourse
} = require('../models/courseModel');
const { Category } = require('../models/category');
const { Instructor } = require('../models/instructor');
const { CertificateTemplate } = require('../models/certificateTemplate');
const { findMediaFileById, findMediaFilesByLMS } = require('../models/mediaFileModel');
const { findQuizById, findQuizzesByLMS } = require('../models/quizModel');
const { getMembershipContext, requirePermission } = require('./accessService');

const SECTION_TYPES = ['Video', 'Content', 'Quiz'];

const serializeCourse = (course) => {
  if (!course) {
    return null;
  }

  const category = course.Category_ID;
  const instructor = course.Instructor_ID;
  const certificateTemplate = course.Certificate_Template_ID;

  return {
    id: course._id,
    lmsId: course.LMS_ID,
    title: course.Title,
    thumbnail: course.Thumbnail || '',
    dateAdded: course.Date_added,
    description: course.Description || '',
    instructorId: instructor && instructor._id ? instructor._id : course.Instructor_ID || null,
    instructorName: instructor && instructor.Name ? instructor.Name : '',
    categoryId: category && category._id ? category._id : course.Category_ID || null,
    categoryName: category && category.Category_Name ? category.Category_Name : '',
    certificateTemplateId:
      certificateTemplate && certificateTemplate._id
        ? certificateTemplate._id
        : course.Certificate_Template_ID || null,
    certificateTemplateName:
      certificateTemplate && certificateTemplate.Name ? certificateTemplate.Name : '',
    prerequisites: (course.Prerequisites || []).map((item) => String(item)),
    sections: (course.Sections || []).map((section) => ({
      sectionTitle: section.Section_Title,
      sectionType: section.Section_Type,
      resourceId: section.Resource_ID ? String(section.Resource_ID) : '',
      sectionPrerequisites: (section.Section_Prerequisites || []).map((prereq) => ({
        sectionId: prereq.section_id,
        percentageOfCompletion: prereq.Precentage_Of_Completion
      }))
    }))
  };
};

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

const normalizeSections = (sections) => {
  if (!Array.isArray(sections)) {
    return [];
  }

  return sections.map((section) => ({
    Section_Title: String(section.sectionTitle || section.Section_Title || '').trim(),
    Section_Type: section.sectionType || section.Section_Type,
    Resource_ID: section.resourceId || section.Resource_ID || undefined,
    Section_Prerequisites: (section.sectionPrerequisites || section.Section_Prerequisites || []).map(
      (prereq) => ({
        section_id: Number(prereq.sectionId ?? prereq.section_id),
        Precentage_Of_Completion: Number(
          prereq.percentageOfCompletion ?? prereq.Precentage_Of_Completion ?? 0
        )
      })
    )
  }));
};

const SECTION_MEDIA_TYPES = {
  Video: 'Video',
  Content: 'Content'
};

const validateSectionResources = async (lmsId, sections) => {
  for (let index = 0; index < sections.length; index += 1) {
    const section = sections[index];

    if (!section.Resource_ID) {
      continue;
    }

    if (section.Section_Type === 'Quiz') {
      const quiz = await findQuizById(lmsId, section.Resource_ID);

      if (!quiz) {
        throw createError(400, `Section ${index + 1} references a quiz that was not found in this LMS`);
      }

      continue;
    }

    const mediaFile = await findMediaFileById(lmsId, section.Resource_ID);

    if (!mediaFile) {
      throw createError(
        400,
        `Section ${index + 1} references a media file that was not found in this LMS`
      );
    }

    const expectedType = SECTION_MEDIA_TYPES[section.Section_Type];

    if (expectedType && mediaFile.File_Type !== expectedType) {
      throw createError(
        400,
        `Section ${index + 1} requires a ${expectedType} media file, but the selected file is ${mediaFile.File_Type}`
      );
    }
  }
};

const validateSections = (sections) => {
  sections.forEach((section, index) => {
    if (!section.Section_Title) {
      throw createError(400, `Section ${index + 1} requires a title`);
    }

    if (!SECTION_TYPES.includes(section.Section_Type)) {
      throw createError(400, `Section ${index + 1} has an invalid type`);
    }

    if (section.Resource_ID && !mongoose.Types.ObjectId.isValid(section.Resource_ID)) {
      throw createError(400, `Section ${index + 1} has an invalid resource id`);
    }

    (section.Section_Prerequisites || []).forEach((prereq) => {
      if (Number.isNaN(prereq.section_id)) {
        throw createError(400, `Section ${index + 1} has an invalid section prerequisite`);
      }

      if (prereq.section_id < 0 || prereq.section_id >= sections.length) {
        throw createError(400, `Section ${index + 1} references a section that does not exist`);
      }

      if (prereq.section_id >= index) {
        throw createError(
          400,
          `Section ${index + 1} cannot require a section at the same position or after it`
        );
      }

      const percentage = prereq.Precentage_Of_Completion;

      if (Number.isNaN(percentage) || percentage < 0 || percentage > 100) {
        throw createError(
          400,
          `Section ${index + 1} prerequisite completion must be between 0 and 100`
        );
      }
    });
  });
};

const validatePrerequisites = async (lmsId, prerequisiteIds, courseId) => {
  const ids = Array.isArray(prerequisiteIds) ? prerequisiteIds : [];

  if (ids.length === 0) {
    return;
  }

  const uniqueIds = [...new Set(ids.map(String))];

  if (courseId && uniqueIds.includes(String(courseId))) {
    throw createError(400, 'A course cannot be its own prerequisite');
  }

  uniqueIds.forEach((id) => assertValidObjectId(id, 'Prerequisite course id'));

  const existingCourses = await findCoursesByIds(lmsId, uniqueIds);

  if (existingCourses.length !== uniqueIds.length) {
    throw createError(400, 'One or more prerequisite courses were not found in this LMS');
  }
};

const validateRelatedEntities = async (lmsId, payload) => {
  if (payload.Category_ID) {
    assertValidObjectId(payload.Category_ID, 'Category id');
    const category = await Category.findOne({ _id: payload.Category_ID, LMS_ID: lmsId });

    if (!category) {
      throw createError(400, 'Category was not found in this LMS');
    }
  }

  if (payload.Instructor_ID) {
    assertValidObjectId(payload.Instructor_ID, 'Instructor id');
    const instructor = await Instructor.findOne({ _id: payload.Instructor_ID, LMS_ID: lmsId });

    if (!instructor) {
      throw createError(400, 'Instructor was not found in this LMS');
    }
  }

  if (payload.Certificate_Template_ID) {
    assertValidObjectId(payload.Certificate_Template_ID, 'Certificate template id');
    const template = await CertificateTemplate.findOne({
      _id: payload.Certificate_Template_ID,
      LMS_ID: lmsId
    });

    if (!template) {
      throw createError(400, 'Certificate template was not found in this LMS');
    }
  }
};

const buildCoursePayload = (payload) => {
  const title = String((payload && payload.title) || '').trim();

  if (!title) {
    throw createError(400, 'Course title is required');
  }

  const sections = normalizeSections(payload.sections);
  validateSections(sections);

  return {
    Title: title,
    Thumbnail: payload.thumbnail || '',
    Description: payload.description || '',
    Instructor_ID: payload.instructorId || undefined,
    Category_ID: payload.categoryId || undefined,
    Certificate_Template_ID: payload.certificateTemplateId || undefined,
    Prerequisites: payload.prerequisites || [],
    Sections: sections
  };
};

const listCourses = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await getMembershipContext(adminId, lmsId);
  const courses = await findCoursesByLMS(lmsId);

  return courses.map(serializeCourse);
};

const getCourse = async (adminId, lmsId, courseId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(courseId, 'Course id');
  await getMembershipContext(adminId, lmsId);

  const course = await findCourseById(lmsId, courseId);

  if (!course) {
    throw createError(404, 'Course was not found');
  }

  return serializeCourse(course);
};

const createCourseForLms = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_courses');

  const courseData = buildCoursePayload(payload);
  await validateRelatedEntities(lmsId, courseData);
  await validatePrerequisites(lmsId, courseData.Prerequisites);
  await validateSectionResources(lmsId, courseData.Sections);

  const course = await createCourse({
    LMS_ID: lmsId,
    ...courseData
  });

  const populated = await findCourseById(lmsId, course._id);

  return serializeCourse(populated);
};

const updateCourseForLms = async (adminId, lmsId, courseId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(courseId, 'Course id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const existing = await findCourseById(lmsId, courseId);

  if (!existing) {
    throw createError(404, 'Course was not found');
  }

  const courseData = buildCoursePayload(payload);
  await validateRelatedEntities(lmsId, courseData);
  await validatePrerequisites(lmsId, courseData.Prerequisites, courseId);
  await validateSectionResources(lmsId, courseData.Sections);

  const updated = await updateCourse(lmsId, courseId, courseData);

  return serializeCourse(updated);
};

const deleteCourseForLms = async (adminId, lmsId, courseId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(courseId, 'Course id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const deleted = await deleteCourse(lmsId, courseId);

  if (!deleted) {
    throw createError(404, 'Course was not found');
  }

  return { id: deleted._id };
};

const getCourseFormOptions = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await getMembershipContext(adminId, lmsId);

  const [categories, instructors, certificateTemplates, courses, mediaFiles, quizzes] =
    await Promise.all([
      Category.find({ LMS_ID: lmsId }).sort({ Category_Name: 1 }),
      Instructor.find({ LMS_ID: lmsId }).sort({ Name: 1 }),
      CertificateTemplate.find({ LMS_ID: lmsId }).sort({ Name: 1 }),
      findCoursesByLMS(lmsId),
      findMediaFilesByLMS(lmsId),
      findQuizzesByLMS(lmsId)
    ]);

  return {
    categories: categories.map((item) => ({
      id: item._id,
      name: item.Category_Name || 'Untitled category'
    })),
    instructors: instructors.map((item) => ({
      id: item._id,
      name: item.Name || 'Untitled instructor'
    })),
    certificateTemplates: certificateTemplates.map((item) => ({
      id: item._id,
      name: item.Name || 'Untitled template'
    })),
    courses: courses.map((item) => ({
      id: item._id,
      title: item.Title
    })),
    mediaFiles: mediaFiles.map((item) => ({
      id: item._id,
      title: item.Title,
      fileType: item.File_Type,
      fileUrl: item.File_URL
    })),
    quizzes: quizzes.map((item) => ({
      id: item._id,
      name: item.name,
      totalPoints: item.total_points ?? 0,
      timeLimit: item.time_limit ?? null
    }))
  };
};

module.exports = {
  listCourses,
  getCourse,
  createCourseForLms,
  updateCourseForLms,
  deleteCourseForLms,
  getCourseFormOptions
};
