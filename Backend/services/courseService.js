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
const { findLmsConfigurationById } = require('../models/lmsConfiguration');
const {
  findMonetizationPlansByAsset,
  findActivePlansByAssetType,
  findAllPlansByAsset,
  deletePlansByAsset
} = require('../models/monetizationPlan');
const { countEnrollmentsByAsset } = require('../models/enrollment');
const { countIssuedCertificatesByCourse } = require('../models/issuedCertificate');
const { countTransactionsByPlans } = require('../models/studentTransaction');
const { isCommerceEnabled } = require('../utils/commerce');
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
    status: course.status || 'Draft',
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
      id: String(section._id),
      sectionTitle: section.Section_Title,
      sectionType: section.Section_Type,
      resourceId: section.Resource_ID ? String(section.Resource_ID) : '',
      sectionPrerequisites: (section.Section_Prerequisites || []).map((prereq) => ({
        sectionId: prereq.section_id ? String(prereq.section_id) : '',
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

// Coerce a client-supplied section id (24-hex or ObjectId) into an ObjectId,
// generating a fresh one when absent so new sections get a stable identity.
const resolveSectionId = (value) => {
  if (value && mongoose.Types.ObjectId.isValid(value)) {
    return new mongoose.Types.ObjectId(value);
  }
  return new mongoose.Types.ObjectId();
};

const normalizeSections = (sections) => {
  if (!Array.isArray(sections)) {
    return [];
  }

  return sections.map((section) => ({
    _id: resolveSectionId(section.id || section._id),
    Section_Title: String(section.sectionTitle || section.Section_Title || '').trim(),
    Section_Type: section.sectionType || section.Section_Type,
    Resource_ID: section.resourceId || section.Resource_ID || undefined,
    Section_Prerequisites: (section.sectionPrerequisites || section.Section_Prerequisites || []).map(
      (prereq) => {
        const rawId = prereq.sectionId ?? prereq.section_id;
        return {
          section_id: rawId && mongoose.Types.ObjectId.isValid(rawId)
            ? new mongoose.Types.ObjectId(rawId)
            : rawId,
          Precentage_Of_Completion: Number(
            prereq.percentageOfCompletion ?? prereq.Precentage_Of_Completion ?? 0
          )
        };
      }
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
  // Map each section's stable id → its position + type, used to validate that a
  // prerequisite refers to an EARLIER sibling and to enforce the FR-07 rule.
  const sectionById = new Map();
  sections.forEach((section, index) => {
    sectionById.set(String(section._id), { index, type: section.Section_Type });
  });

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
      const refId = prereq.section_id ? String(prereq.section_id) : '';
      const target = sectionById.get(refId);

      if (!target) {
        throw createError(400, `Section ${index + 1} references a section that does not exist`);
      }

      if (target.index >= index) {
        throw createError(
          400,
          `Section ${index + 1} cannot require a section at the same position or after it`
        );
      }

      const percentage = Number(prereq.Precentage_Of_Completion);

      if (Number.isNaN(percentage) || percentage < 0 || percentage > 100) {
        throw createError(
          400,
          `Section ${index + 1} prerequisite completion must be between 0 and 100`
        );
      }

      // Decision 21(b) / FR-07 — Content (PDF/PPT) has no meaningful watch %, so a
      // completion threshold on a Content prerequisite is rejected.
      if (target.type === 'Content' && percentage > 0) {
        throw createError(
          400,
          `Section ${index + 1} cannot set a completion percentage on a Content-type prerequisite`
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

  // Decision 20 edge — reject prerequisite CYCLES (A→B→A), not just self-refs.
  // Only reachable when editing an existing course (a brand-new course cannot yet
  // be anyone's prerequisite). Walk each proposed prereq's transitive prereqs and
  // fail if the walk reaches this course.
  if (courseId) {
    const all = await findCoursesByLMS(lmsId);
    const prereqGraph = new Map(
      all.map((c) => [String(c._id), (c.Prerequisites || []).map(String)])
    );
    // Apply the proposed change to the graph copy for this course.
    prereqGraph.set(String(courseId), uniqueIds);

    const target = String(courseId);
    const seen = new Set();
    const stack = [...uniqueIds];
    while (stack.length > 0) {
      const node = stack.pop();
      if (node === target) {
        throw createError(400, 'Prerequisites cannot form a cycle');
      }
      if (seen.has(node)) {
        continue;
      }
      seen.add(node);
      (prereqGraph.get(node) || []).forEach((next) => stack.push(next));
    }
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
    // Both relationships are optional. Persist null so an admin can also clear
    // an existing assignment while editing a course.
    Instructor_ID: payload.instructorId || null,
    Category_ID: payload.categoryId || null,
    // Certificate issuance is opt-in per course. Preserve null so editing a
    // course can explicitly remove a previously assigned template.
    Certificate_Template_ID: payload.certificateTemplateId || null,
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

const COURSE_STATUSES = ['Draft', 'Published', 'Archived'];

// Non-throwing variant of validateSectionResources — collects per-section
// failures so the publish modal can list everything that's wrong at once.
const collectResourceFailures = async (lmsId, sections) => {
  const failures = [];
  for (let index = 0; index < sections.length; index += 1) {
    const section = sections[index];

    if (!section.Resource_ID) {
      failures.push(`Section ${index + 1} ("${section.Section_Title}") has no resource`);
      continue;
    }

    if (section.Section_Type === 'Quiz') {
      const quiz = await findQuizById(lmsId, section.Resource_ID);
      if (!quiz) {
        failures.push(`Section ${index + 1} references a quiz that no longer exists`);
      }
      continue;
    }

    const mediaFile = await findMediaFileById(lmsId, section.Resource_ID);
    if (!mediaFile) {
      failures.push(`Section ${index + 1} references a media file that no longer exists`);
      continue;
    }
    const expectedType = SECTION_MEDIA_TYPES[section.Section_Type];
    if (expectedType && mediaFile.File_Type !== expectedType) {
      failures.push(
        `Section ${index + 1} requires a ${expectedType} file but is linked to a ${mediaFile.File_Type} file`
      );
    }
  }
  return failures;
};

// Decision 17 — the validity checks a course must pass before it can be Published.
const getCoursePublishChecks = async (lmsId, course) => {
  const checks = [];
  const sections = course.Sections || [];

  checks.push({
    key: 'sections',
    label: 'Has at least one section',
    ok: sections.length >= 1,
    message: sections.length >= 1 ? '' : 'Add at least one section to the course'
  });

  const resourceFailures = await collectResourceFailures(lmsId, sections);
  checks.push({
    key: 'resources',
    label: 'Every section has a valid resource',
    ok: resourceFailures.length === 0,
    message: resourceFailures.join('; ')
  });

  const lms = await findLmsConfigurationById(lmsId);
  if (isCommerceEnabled(lms)) {
    const [coursePlans, categoryPlans, platformPlans] = await Promise.all([
      findMonetizationPlansByAsset(lmsId, 'Course', course._id),
      course.Category_ID
        ? findMonetizationPlansByAsset(
            lmsId,
            'Category',
            course.Category_ID._id || course.Category_ID
          )
        : Promise.resolve([]),
      findActivePlansByAssetType(lmsId, 'Platform')
    ]);
    const accessPlanCount =
      coursePlans.length + categoryPlans.length + platformPlans.length;
    checks.push({
      key: 'plan',
      label: 'Has a storefront pricing path',
      ok: accessPlanCount >= 1,
      message:
        accessPlanCount >= 1
          ? ''
          : 'Add a course plan, or cover this course with a category or platform plan'
    });
  }

  return checks;
};

const getCoursePublishStatus = async (adminId, lmsId, courseId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }
  assertValidObjectId(courseId, 'Course id');
  await getMembershipContext(adminId, lmsId);

  const course = await findCourseById(lmsId, courseId);
  if (!course) {
    throw createError(404, 'Course was not found');
  }

  const checks = await getCoursePublishChecks(lmsId, course);
  // Decision 18 — number of enrolled students, used to warn before destructive edits.
  const enrolledCount = await countEnrollmentsByAsset(lmsId, 'Course', courseId);
  return {
    status: course.status || 'Draft',
    checks,
    publishable: checks.every((c) => c.ok),
    enrolledCount
  };
};

const getCoursePricingCoverage = async (adminId, lmsId, courseId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }
  assertValidObjectId(courseId, 'Course id');
  await getMembershipContext(adminId, lmsId);

  const [course, lms] = await Promise.all([
    findCourseById(lmsId, courseId),
    findLmsConfigurationById(lmsId)
  ]);
  if (!course) {
    throw createError(404, 'Course was not found');
  }
  if (!isCommerceEnabled(lms)) {
    return { commerceEnabled: false, plans: [] };
  }

  const [coursePlans, categoryPlans, platformPlans] = await Promise.all([
    findMonetizationPlansByAsset(lmsId, 'Course', courseId),
    course.Category_ID
      ? findMonetizationPlansByAsset(
          lmsId,
          'Category',
          course.Category_ID._id || course.Category_ID
        )
      : Promise.resolve([]),
    findActivePlansByAssetType(lmsId, 'Platform')
  ]);

  return {
    commerceEnabled: true,
    plans: [...coursePlans, ...categoryPlans, ...platformPlans].map((plan) => ({
      id: plan._id,
      assetType: plan.asset_type,
      assetId: plan.asset_id,
      monetizationType: plan.monetization_type,
      price: plan.price,
      name: plan.name || null,
      defaultPolicy: plan.default_policy || null,
      archived: Boolean(plan.archived)
    }))
  };
};

// Decision 17 — move a course between Draft / Published / Archived.
const setCourseStatus = async (adminId, lmsId, courseId, nextStatus) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }
  assertValidObjectId(courseId, 'Course id');

  if (!COURSE_STATUSES.includes(nextStatus)) {
    throw createError(400, 'Invalid course status');
  }

  await requirePermission(adminId, lmsId, 'manage_courses');

  const course = await findCourseById(lmsId, courseId);
  if (!course) {
    throw createError(404, 'Course was not found');
  }

  // Publishing (from Draft or Archived) must pass the validity checks.
  if (nextStatus === 'Published') {
    const checks = await getCoursePublishChecks(lmsId, course);
    const failing = checks.filter((c) => !c.ok);
    if (failing.length > 0) {
      throw createError(422, 'Course does not meet the publishing requirements', { checks });
    }
  }

  const statusPatch = { status: nextStatus };
  if (nextStatus === 'Published' && course.status !== 'Published') {
    statusPatch.Published_at = new Date();
  }
  const updated = await updateCourse(lmsId, courseId, statusPatch);
  return serializeCourse(updated);
};

const deleteCourseForLms = async (adminId, lmsId, courseId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(courseId, 'Course id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const course = await findCourseById(lmsId, courseId);
  if (!course) {
    throw createError(404, 'Course was not found');
  }

  // Decision 19 — hard-delete only an unused Draft. Anything with history
  // (enrollments, transactions, or issued certificates) is Archive-only.
  if ((course.status || 'Draft') !== 'Draft') {
    throw createError(409, 'Only Draft courses can be deleted — archive this course instead');
  }

  const plans = await findAllPlansByAsset(lmsId, 'Course', courseId);
  const planIds = plans.map((p) => p._id);
  const [enrollments, certificates, transactions] = await Promise.all([
    countEnrollmentsByAsset(lmsId, 'Course', courseId),
    countIssuedCertificatesByCourse(lmsId, courseId),
    countTransactionsByPlans(lmsId, planIds)
  ]);

  if (enrollments > 0 || certificates > 0 || transactions > 0) {
    throw createError(
      409,
      'This course has enrollment, transaction, or certificate history — archive it instead of deleting'
    );
  }

  // Safe to remove: drop the course and clean up its (unused) pricing plans.
  const deleted = await deleteCourse(lmsId, courseId);
  if (!deleted) {
    throw createError(404, 'Course was not found');
  }
  await deletePlansByAsset(lmsId, 'Course', courseId);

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
  setCourseStatus,
  getCoursePublishStatus,
  getCoursePricingCoverage,
  getCourseFormOptions,
  // exported for unit tests (pure, no DB)
  buildCoursePayload,
  normalizeSections,
  validateSections
};
