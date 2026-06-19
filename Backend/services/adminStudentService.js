/**
 * Admin-side student management (LMS staff managing the students of a tenant).
 *
 * Gated by the `manage_students` permission. Distinct from `studentService.js`,
 * which serves the student-facing portal. Reuses the shared registration-field
 * validator so admin-entered data obeys the same rules as self-registration.
 */

const createError = require('http-errors');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const { requirePermission } = require('./accessService');
const { serializeStudent } = require('./studentService');
const { findLmsConfigurationById } = require('../models/lmsConfiguration');
const {
  createStudent,
  findStudentByEmail,
  findStudentById,
  findStudentsByLMS,
  updateStudent,
  anonymizeStudent
} = require('../models/student');
const { deactivateEnrollmentsByStudent } = require('../models/enrollment');
const { deleteQuizSubmissionsByStudent } = require('../models/quizSubmission');
const { deleteProgressByStudent } = require('../models/courseProgress');
const { clearCart } = require('../models/cart');
const { deleteUploadedFile } = require('../utils/upload');
const { validateSubmission } = require('../utils/registrationValidator');

const BCRYPT_ROUNDS = 10;

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

// Resolve the LMS, ensuring it exists, and return its active registration fields.
const getActiveRegistrationFields = async (lmsId) => {
  const lms = await findLmsConfigurationById(lmsId);

  if (!lms) {
    throw createError(404, 'LMS was not found');
  }

  return (lms.regestiration_settings || []).filter((field) => field.Active);
};

// Normalize an incoming additional_fields payload (array of
// { unique_key, Value, field_type }) into both a validation map and the
// persisted array shape, validated against the active registration fields.
const buildAdditionalFields = (rawFields, activeFields, { partial = false } = {}) => {
  const entries = Array.isArray(rawFields) ? rawFields : [];
  const submissionMap = {};

  for (const entry of entries) {
    if (entry && entry.unique_key) {
      submissionMap[entry.unique_key] = entry.Value;
    }
  }

  const result = validateSubmission(submissionMap, activeFields, { partial });

  if (!result.valid) {
    const error = createError(400, 'Validation failed');
    error.validationErrors = result.errors;
    throw error;
  }

  const additionalFields = entries
    .filter((entry) => entry && entry.unique_key)
    .map((entry) => ({
      unique_key: entry.unique_key,
      Value: entry.Value,
      field_type: entry.field_type || ''
    }));

  return additionalFields;
};

const assertStudentInLms = async (studentId, lmsId) => {
  assertValidObjectId(studentId, 'Student id');
  const student = await findStudentById(studentId);

  if (!student || String(student.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Student was not found');
  }

  return student;
};

const listStudents = async (adminId, lmsId, { search } = {}) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_students');
  const students = await findStudentsByLMS(lmsId, { search });

  return students.map(serializeStudent);
};

const getStudent = async (adminId, lmsId, studentId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_students');
  const student = await assertStudentInLms(studentId, lmsId);

  return serializeStudent(student);
};

const createStudentForLms = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_students');

  const data = payload || {};
  const email = normalizeEmail(data.email);
  const password = String(data.password || '');
  const name = String(data.name || '').trim();
  const phone = String(data.phone_number || '').trim();

  if (!email) {
    throw createError(400, 'Email is required');
  }

  if (!password || password.length < 8) {
    throw createError(400, 'Password must be at least 8 characters');
  }

  const existing = await findStudentByEmail(lmsId, email);

  if (existing) {
    throw createError(409, 'A student with this email already exists');
  }

  const activeFields = await getActiveRegistrationFields(lmsId);
  const additionalFields = buildAdditionalFields(data.additional_fields, activeFields);

  const student = await createStudent({
    LMS_ID: lmsId,
    name: name || undefined,
    email,
    phone_number: phone || undefined,
    password: await bcrypt.hash(password, BCRYPT_ROUNDS),
    additional_fields: additionalFields,
    status: 'active'
  });

  return serializeStudent(student);
};

const updateStudentForLms = async (adminId, lmsId, studentId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_students');
  const existing = await assertStudentInLms(studentId, lmsId);

  const data = payload || {};
  const updates = {};

  if (data.name !== undefined) {
    updates.name = String(data.name || '').trim();
  }

  if (data.phone_number !== undefined) {
    updates.phone_number = String(data.phone_number || '').trim();
  }

  if (data.email !== undefined) {
    const email = normalizeEmail(data.email);

    if (!email) {
      throw createError(400, 'Email cannot be empty');
    }

    if (email !== existing.email) {
      const duplicate = await findStudentByEmail(lmsId, email);

      if (duplicate && String(duplicate._id) !== String(studentId)) {
        throw createError(409, 'A student with this email already exists');
      }

      updates.email = email;
    }
  }

  if (data.password) {
    if (String(data.password).length < 8) {
      throw createError(400, 'Password must be at least 8 characters');
    }

    updates.password = await bcrypt.hash(String(data.password), BCRYPT_ROUNDS);
  }

  if (data.additional_fields !== undefined) {
    const activeFields = await getActiveRegistrationFields(lmsId);
    updates.additional_fields = buildAdditionalFields(data.additional_fields, activeFields);
  }

  if (Object.keys(updates).length === 0) {
    return serializeStudent(existing);
  }

  const updated = await updateStudent(studentId, updates);

  return serializeStudent(updated);
};

const setStudentStatus = async (adminId, lmsId, studentId, status) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  if (!['active', 'suspended'].includes(status)) {
    throw createError(400, 'Status must be "active" or "suspended"');
  }

  await requirePermission(adminId, lmsId, 'manage_students');
  await assertStudentInLms(studentId, lmsId);

  const updated = await updateStudent(studentId, { status });

  return serializeStudent(updated);
};

// Collect every uploaded-file URL stored in a student's custom field values.
// File-upload values are either a single { url } object or an array of them.
const collectUploadedFileUrls = (student) => {
  const urls = [];
  for (const field of student.additional_fields || []) {
    const value = field.Value;
    const items = Array.isArray(value) ? value : [value];
    for (const item of items) {
      if (item && typeof item === 'object' && item.url) {
        urls.push(item.url);
      }
    }
  }
  return urls;
};

// Erase / anonymize a student (Decision 36). Scrubs PII + custom values, unsets
// identity, purges uploaded files, deactivates (retains) enrollments, and purges
// quiz submissions + course progress + cart. studentTransaction and
// issuedCertificate are intentionally RETAINED (financial + credential record);
// the cert's snapshot holder_name keeps the PDF + public verification valid.
const deleteStudentForLms = async (adminId, lmsId, studentId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_students');
  const student = await assertStudentInLms(studentId, lmsId);

  // Purge uploaded registration files from disk.
  for (const url of collectUploadedFileUrls(student)) {
    deleteUploadedFile(url);
  }

  // Anonymize: scrub PII + custom values, unset identity, tombstone the record.
  await anonymizeStudent(studentId, {
    name: 'Removed student',
    additional_fields: [],
    status: 'deleted',
    student_id: undefined
  });

  // Stop access but keep enrollment history; purge learning history + cart.
  await deactivateEnrollmentsByStudent(lmsId, studentId);
  await deleteQuizSubmissionsByStudent(studentId);
  await deleteProgressByStudent(lmsId, studentId);
  await clearCart(lmsId, studentId);

  return { id: student._id, status: 'deleted' };
};

module.exports = {
  listStudents,
  getStudent,
  createStudentForLms,
  updateStudentForLms,
  setStudentStatus,
  deleteStudentForLms
};
