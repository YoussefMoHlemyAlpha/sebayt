/**
 * Student-facing service for Account operations (§8.10.1).
 *
 * Handles registration, login, profile update, and registration field retrieval.
 * JWT tokens follow the same pattern as the existing studentAuth middleware:
 *   payload = { sub: studentMongoId, lmsId: lmsMongoId }
 */

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const createError = require('http-errors');
const { findLmsConfigurationByDomain, resolveDomainMatch } = require('../models/lmsConfiguration');
const { findCategoriesByLMS } = require('../models/category');
const { findCoursesByLMS, findPublishedCoursesByLMS } = require('../models/courseModel');
const { findInstructorsByLMS } = require('../models/instructor');
const { findPublishedBundlesByLMS } = require('../models/bundle');
const { findActiveMonetizationPlansByLms } = require('../models/monetizationPlan');
const { getDefaultWebsiteConfiguration, orderSections } = require('../config/websiteDefaults');
const { isCommerceEnabled } = require('../utils/commerce');
const {
  createStudent,
  findStudentByEmail,
  findStudentByEmailOrPhone,
  findStudentById,
  updateStudent
} = require('../models/student');
const { validateSubmission } = require('../utils/registrationValidator');

const STUDENT_TOKEN_SECRET = process.env.STUDENT_TOKEN_SECRET || 'sebayt-student-dev-secret';
const TOKEN_TTL = '7d';
const BCRYPT_ROUNDS = 10;

// ── Helpers ──

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const signStudentToken = (studentId, lmsId) => {
  return jwt.sign({ sub: String(studentId), lmsId: String(lmsId) }, STUDENT_TOKEN_SECRET, { expiresIn: TOKEN_TTL });
};

/**
 * Resolve LMS_ID from a domain string.
 * Used by every student-facing endpoint that takes :domain as a URL param.
 */
const resolveLmsByDomain = async (domain) => {
  if (!domain) {
    throw createError(400, 'Domain is required');
  }

  const lms = await findLmsConfigurationByDomain(domain);

  if (!lms) {
    throw createError(404, 'LMS not found for this domain');
  }

  return lms;
};

/**
 * Serialize a Student document for API responses.
 * NEVER returns the password hash.
 */
const serializeStudent = (student) => ({
  id: student._id,
  lmsId: student.LMS_ID,
  studentId: student.student_id,
  name: student.name,
  email: student.email,
  phoneNumber: student.phone_number,
  status: student.status || 'active',
  additionalFields: (student.additional_fields || []).map((f) => ({
    uniqueKey: f.unique_key,
    value: f.Value,
    fieldType: f.field_type
  })),
  createdAt: student.createdAt,
  updatedAt: student.updatedAt
});

// A stored value counts as "missing" with the same emptiness rule the validator
// uses (undefined / null / '' / empty array).
const isValueEmpty = (value) =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/**
 * Decision 35: compare a student's stored custom fields against the LMS's
 * currently active+required fields. Returns which required fields are unfilled
 * so the storefront can prompt a "complete your profile" step. Grandfathered —
 * never blocks login, only flags.
 */
const computeProfileCompletion = (student, lms) => {
  const requiredFields = (lms.regestiration_settings || []).filter(
    (f) => f.Active && f.Required
  );

  const valueByKey = new Map(
    (student.additional_fields || []).map((f) => [f.unique_key, f.Value])
  );

  const missingRequiredFields = requiredFields
    .filter((f) => isValueEmpty(valueByKey.get(f.unique_key)))
    .map((f) => ({ uniqueKey: f.unique_key, fieldName: f.field_name || f.unique_key }));

  return { complete: missingRequiredFields.length === 0, missingRequiredFields };
};

// ── GET /api/lms/:domain  (public LMS profile) ──

/**
 * Return the public-safe profile of an LMS, resolved by its domain.
 * Used by the tenant storefront (client-frontend) to render branding and
 * basic info without authentication. Never expose secrets or internal config.
 */
const getPublicLmsProfile = async (domain) => {
  // Resolve with HOW it matched so the storefront can redirect old (in-grace)
  // subdomains to the canonical one (Decision 48).
  const { lms, via } = await resolveDomainMatch(domain);
  if (!lms) {
    throw createError(404, 'LMS not found for this domain');
  }
  const commerceEnabled = isCommerceEnabled(lms);
  const [categories, courses, instructors, bundles, plans] = await Promise.all([
    findCategoriesByLMS(lms.LMS_ID),
    findPublishedCoursesByLMS(lms.LMS_ID),
    findInstructorsByLMS(lms.LMS_ID),
    findPublishedBundlesByLMS(lms.LMS_ID),
    commerceEnabled ? findActiveMonetizationPlansByLms(lms.LMS_ID) : Promise.resolve([])
  ]);

  // Cheapest active plan price per asset (storefront cards show "from $X").
  const cheapestByAsset = new Map();
  const platformPlans = [];
  let hasCategoryPlans = false;
  let hasBundlePlans = false;
  for (const plan of plans) {
    if (plan.asset_type === 'Platform') {
      platformPlans.push(plan);
      continue;
    }
    if (plan.asset_type === 'Category') hasCategoryPlans = true;
    if (plan.asset_type === 'Bundle') hasBundlePlans = true;
    const key = `${plan.asset_type}:${String(plan.asset_id)}`;
    const current = cheapestByAsset.get(key);
    if (current === undefined || plan.price < current) {
      cheapestByAsset.set(key, plan.price);
    }
  }
  const cheapestFor = (assetType, assetId) => {
    if (!commerceEnabled) return null;
    const v = cheapestByAsset.get(`${assetType}:${String(assetId)}`);
    return v === undefined ? null : v;
  };
  const platformFrom = commerceEnabled && platformPlans.length
    ? platformPlans.reduce((min, p) => (min === null || p.price < min ? p.price : min), null)
    : null;

  const metadata = lms.Meta_Data || {};
  const defaultWebsite = getDefaultWebsiteConfiguration(lms.LMS_Name);
  const storedWebsite = metadata.website || {};
  const website = {
    ...defaultWebsite,
    ...storedWebsite,
    theme: {
      ...defaultWebsite.theme,
      ...(storedWebsite.theme || {})
    },
    content: {
      ...defaultWebsite.content,
      ...(storedWebsite.content || {})
    },
    // Union with the canonical section list so sections added since this tenant
    // last saved (e.g. the commerce sliders) appear without losing saved order.
    sections: orderSections(storedWebsite.sections)
  };

  return {
    lmsId: lms.LMS_ID,
    name: lms.LMS_Name,
    subdomain: lms.subdomain,
    // Back-compat alias (== subdomain).
    domain: lms.subdomain,
    customDomains: (lms.customDomains || [])
      .filter((d) => d.status === 'verified')
      .map((d) => d.domain),
    // Decision 48 — when resolved via an in-grace previous subdomain, the
    // storefront should redirect to the canonical subdomain.
    resolvedVia: via,
    canonicalSubdomain: lms.subdomain,
    logo: lms.Logo || null,
    currency: lms.Currency || 'USD',
    commerceEnabled,
    metaData: {
      ...metadata,
      website
    },
    catalog: {
      categories: categories.slice(0, 8).map((category) => ({
        id: category._id,
        name: category.Category_Name,
        photo: category.Photo || '',
        fromPrice: cheapestFor('Category', category._id)
      })),
      courses: courses.slice(0, 8).map((course) => ({
        id: course._id,
        title: course.Title,
        description: course.Description || '',
        thumbnail: course.Thumbnail || '',
        category: course.Category_ID ? course.Category_ID.Category_Name || '' : '',
        instructor: course.Instructor_ID ? course.Instructor_ID.Name || '' : '',
        instructorId: course.Instructor_ID ? String(course.Instructor_ID._id) : null,
        instructorPhoto: course.Instructor_ID ? course.Instructor_ID.Photo || '' : '',
        lessons: (course.Sections || []).length,
        sectionTypes: (course.Sections || []).reduce((counts, section) => {
          counts[section.Section_Type] = (counts[section.Section_Type] || 0) + 1;
          return counts;
        }, {}),
        hasCertificate: Boolean(course.Certificate_Template_ID),
        fromPrice: cheapestFor('Course', course._id)
      })),
      bundles: bundles.slice(0, 8).map((bundle) => ({
        id: bundle._id,
        name: bundle.Bundle_name,
        courseCount: (bundle.Courses || []).length,
        fromPrice: cheapestFor('Bundle', bundle._id)
      })),
      instructors: instructors.slice(0, 6).map((instructor) => ({
        id: instructor._id,
        name: instructor.Name,
        photo: instructor.Photo || '',
        description: instructor.Description || ''
      })),
      platformFromPrice: platformFrom,
      // Compact platform plan list for the landing "Platform plans" slider.
      platformPlans: commerceEnabled
        ? platformPlans.slice(0, 8).map((plan) => ({
            id: plan._id,
            name: plan.name || 'Platform access',
            price: plan.price,
            isFree: plan.price <= 0
          }))
        : [],
      // Availability flags (computed across ALL active plans, not the sliced
      // card lists) — drive the navbar "Plans" link + section visibility.
      hasCategoryPlans: commerceEnabled && hasCategoryPlans,
      hasBundlePlans: commerceEnabled && hasBundlePlans,
      // Full counts so the storefront knows when to show a "View all" button.
      coursesTotal: courses.length,
      categoriesTotal: categories.length,
      bundlesTotal: bundles.length,
      instructorsTotal: instructors.length,
      platformPlansTotal: commerceEnabled ? platformPlans.length : 0
    }
  };
};

// ── §8.10.1.1  GET /api/lms/:domain/registration-fields ──

/**
 * Return active registration fields for a given LMS domain.
 */
const getRegistrationFields = async (domain) => {
  const lms = await resolveLmsByDomain(domain);

  const fields = (lms.regestiration_settings || []).filter((f) => f.Active);

  return fields.map((f) => ({
    fieldName: f.field_name,
    fieldType: f.field_type,
    multiFields: f.multi_fields || [],
    required: f.Required || false,
    description: f.Description || '',
    uniqueKey: f.unique_key,
    validation: f.validation || null
  }));
};

// ── §8.10.1.2  POST /api/lms/:domain/register ──

const registerStudent = async (domain, payload) => {
  const lms = await resolveLmsByDomain(domain);
  const lmsId = lms.LMS_ID;

  const data = payload || {};
  const email = normalizeEmail(data.email);
  const phone = String(data.phone_number || '').trim();
  const password = String(data.password || '');
  const name = String(data.name || '').trim();

  // Basic required field checks
  if (!email) {
    throw createError(400, 'Email is required');
  }

  if (!password || password.length < 8) {
    throw createError(400, 'Password must be at least 8 characters');
  }

  // Check for existing student
  const existing = await findStudentByEmail(lmsId, email);
  if (existing) {
    throw createError(409, 'A student with this email already exists');
  }

  // Validate additional fields against registration settings
  const activeFields = (lms.regestiration_settings || []).filter((f) => f.Active);

  if (activeFields.length > 0 && data.additional_fields) {
    // Build a map of unique_key → value from submission
    const submissionMap = {};
    if (Array.isArray(data.additional_fields)) {
      for (const af of data.additional_fields) {
        submissionMap[af.unique_key] = af.Value;
      }
    } else if (typeof data.additional_fields === 'object') {
      Object.assign(submissionMap, data.additional_fields);
    }

    const validationResult = validateSubmission(submissionMap, activeFields);
    if (!validationResult.valid) {
      const err = createError(400, 'Validation failed');
      err.validationErrors = validationResult.errors;
      throw err;
    }
  }

  // Hash password (same lib/rounds as admin)
  const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);

  // Build additional_fields array
  const additionalFields = [];
  if (data.additional_fields) {
    const entries = Array.isArray(data.additional_fields) ? data.additional_fields : [];
    for (const af of entries) {
      additionalFields.push({
        unique_key: af.unique_key,
        Value: af.Value,
        field_type: af.field_type || ''
      });
    }
  }

  const student = await createStudent({
    LMS_ID: lmsId,
    name: name || undefined,
    email,
    phone_number: phone || undefined,
    password: hashedPassword,
    additional_fields: additionalFields
  });

  return {
    token: signStudentToken(student._id, lmsId),
    student: serializeStudent(student)
  };
};

// ── §8.10.1.3  POST /api/lms/:domain/login ──

const loginStudent = async (domain, payload) => {
  const lms = await resolveLmsByDomain(domain);
  const lmsId = lms.LMS_ID;

  const data = payload || {};
  const identifier = String(data.email || data.phone_number || data.identifier || '').trim();
  const password = String(data.password || '');

  if (!identifier) {
    throw createError(400, 'Email or phone number is required');
  }

  if (!password) {
    throw createError(400, 'Password is required');
  }

  // Query by email OR phone_number (do not leak which one matched)
  const student = await findStudentByEmailOrPhone(lmsId, identifier);

  // Uniform 401 — do not reveal whether the email exists
  if (!student) {
    throw createError(401, 'Invalid credentials');
  }

  if (!student.password) {
    throw createError(401, 'Invalid credentials');
  }

  const passwordMatch = await bcrypt.compare(password, student.password);
  if (!passwordMatch) {
    throw createError(401, 'Invalid credentials');
  }

  if (student.status === 'suspended') {
    throw createError(403, 'This account has been suspended. Please contact support.');
  }

  if (student.status === 'deleted') {
    throw createError(401, 'Invalid credentials');
  }

  const completion = computeProfileCompletion(student, lms);

  return {
    token: signStudentToken(student._id, lmsId),
    student: serializeStudent(student),
    profileComplete: completion.complete,
    missingRequiredFields: completion.missingRequiredFields
  };
};

// ── §8.10.1.4  PATCH /api/lms/:domain/students/me ──

const getStudentForDomain = async (studentId, lmsId, domain) => {
  const lms = await resolveLmsByDomain(domain);

  if (String(lms.LMS_ID) !== String(lmsId)) {
    throw createError(403, 'Token LMS does not match this domain');
  }

  const student = await findStudentById(studentId);
  if (!student) {
    throw createError(404, 'Student not found');
  }

  if (String(student.LMS_ID) !== String(lmsId)) {
    throw createError(403, 'This student does not belong to this LMS');
  }

  if (student.status === 'suspended') {
    throw createError(403, 'This account has been suspended. Please contact support.');
  }

  if (student.status === 'deleted') {
    throw createError(403, 'This account is no longer active.');
  }

  return { lms, student };
};

const getStudentProfile = async (studentId, lmsId, domain) => {
  const { lms, student } = await getStudentForDomain(studentId, lmsId, domain);
  const completion = computeProfileCompletion(student, lms);
  return {
    ...serializeStudent(student),
    profileComplete: completion.complete,
    missingRequiredFields: completion.missingRequiredFields
  };
};

// ── GET /api/lms/:domain/students/me/profile-status (Decision 35) ──
const getProfileStatus = async (studentId, lmsId, domain) => {
  const { lms, student } = await getStudentForDomain(studentId, lmsId, domain);
  return computeProfileCompletion(student, lms);
};

const updateStudentProfile = async (studentId, lmsId, domain, payload) => {
  const { lms, student } = await getStudentForDomain(studentId, lmsId, domain);
  const data = payload || {};
  const updates = {};

  // Update name if provided
  if (data.name !== undefined) {
    updates.name = String(data.name).trim();
  }

  // Update phone if provided
  if (data.phone_number !== undefined) {
    updates.phone_number = String(data.phone_number).trim();
  }

  // Update email if provided (check for duplicates)
  if (data.email !== undefined) {
    const newEmail = normalizeEmail(data.email);
    if (!newEmail) {
      throw createError(400, 'Email is required');
    }

    if (newEmail !== student.email) {
      const existing = await findStudentByEmail(lmsId, newEmail);
      if (existing) {
        throw createError(409, 'A student with this email already exists');
      }
      updates.email = newEmail;
    }
  }

  // Validate and update additional_fields (partial validation)
  if (data.additional_fields) {
    const activeFields = (lms.regestiration_settings || []).filter((f) => f.Active);

    const submissionMap = {};
    if (Array.isArray(data.additional_fields)) {
      for (const af of data.additional_fields) {
        submissionMap[af.unique_key] = af.Value;
      }
    }

    if (activeFields.length > 0) {
      const validationResult = validateSubmission(submissionMap, activeFields, { partial: true });
      if (!validationResult.valid) {
        const err = createError(400, 'Validation failed');
        err.validationErrors = validationResult.errors;
        throw err;
      }
    }

    // Merge with existing additional_fields
    const existingFields = student.additional_fields || [];
    const fieldMap = new Map(existingFields.map((f) => [f.unique_key, f]));

    const newEntries = Array.isArray(data.additional_fields) ? data.additional_fields : [];
    for (const af of newEntries) {
      fieldMap.set(af.unique_key, {
        unique_key: af.unique_key,
        Value: af.Value,
        field_type: af.field_type || (fieldMap.get(af.unique_key) || {}).field_type || ''
      });
    }

    updates.additional_fields = Array.from(fieldMap.values());
  }

  if (Object.keys(updates).length === 0) {
    throw createError(400, 'No fields to update');
  }

  const updated = await updateStudent(studentId, updates);
  return serializeStudent(updated);
};

module.exports = {
  resolveLmsByDomain,
  getPublicLmsProfile,
  getRegistrationFields,
  registerStudent,
  loginStudent,
  getStudentProfile,
  getProfileStatus,
  updateStudentProfile,
  serializeStudent,
  computeProfileCompletion,
  signStudentToken
};
