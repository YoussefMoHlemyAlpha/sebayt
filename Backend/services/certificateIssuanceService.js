/**
 * Certificate issuance (FR-22).
 *
 * `issueIfEligible` is invoked when a course reaches 100% completion: if the
 * course has an assigned template and the student has no certificate yet, it
 * renders a PDF onto the template and stores an IssuedCertificate record.
 */

const fs = require('fs');
const path = require('path');
const createError = require('http-errors');
const { findCourseById } = require('../models/courseModel');
const { findProgress } = require('../models/courseProgress');
const { findStudentById } = require('../models/student');
const { findCertificateTemplateById } = require('../models/certificateTemplate');
const {
  createIssuedCertificate,
  findIssuedCertificateByStudentAndCourse,
  findIssuedCertificatesByStudent,
  findIssuedCertificatesByLMS
} = require('../models/issuedCertificate');
const { requirePermission } = require('./accessService');
const { generateCertificatePdf } = require('../utils/certificatePdf');
const { UPLOADS_DIR } = require('../utils/upload');

const normalizeKey = (key) => String(key || '').toLowerCase().replace(/[^a-z]/g, '');

const formatDate = (date) =>
  date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

// Build the values object keyed by each template field's exact field_key.
const buildFieldValues = (template, { studentName, courseTitle, instructorName, issuedAt }) => {
  const placeholders = {
    studentname: studentName,
    coursetitle: courseTitle,
    instructorname: instructorName,
    issuingdate: formatDate(issuedAt),
    issuedate: formatDate(issuedAt),
    date: formatDate(issuedAt)
  };

  const values = {};
  (template.certificateFields || []).forEach((field) => {
    const resolved = placeholders[normalizeKey(field.field_key)];
    if (resolved !== undefined) {
      values[field.field_key] = resolved;
    }
  });
  return values;
};

/**
 * Issue a certificate for a completed course, if eligible. Idempotent: returns
 * the existing certificate if already issued; returns null if not eligible.
 */
const issueIfEligible = async (lmsId, studentId, courseId) => {
  const progress = await findProgress(lmsId, studentId, courseId);
  if (!progress || !progress.completed) {
    return null;
  }

  const course = await findCourseById(lmsId, courseId);
  if (!course || !course.Certificate_Template_ID) {
    return null;
  }

  const existing = await findIssuedCertificateByStudentAndCourse(lmsId, studentId, courseId);
  if (existing) {
    return existing;
  }

  const templateId = course.Certificate_Template_ID._id || course.Certificate_Template_ID;
  const template = await findCertificateTemplateById(lmsId, templateId);
  if (!template) {
    return null;
  }

  const student = await findStudentById(studentId);
  const issuedAt = new Date();

  const values = buildFieldValues(template, {
    studentName: (student && student.name) || 'Student',
    courseTitle: course.Title || 'Course',
    instructorName: course.Instructor_ID ? course.Instructor_ID.Name || '' : '',
    issuedAt
  });

  const pdfBytes = await generateCertificatePdf(template, values);
  const filename = `${Date.now()}-certificate-${courseId}.pdf`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), pdfBytes);
  const fileUrl = `/uploads/${filename}`;

  return createIssuedCertificate({
    LMS_ID: lmsId,
    certificate_Id: template._id,
    student_id: studentId,
    course_id: courseId,
    file_url: fileUrl,
    issued_at: issuedAt
  });
};

const serializeIssued = (cert, courseTitle) => ({
  id: String(cert._id),
  courseId: String(cert.course_id),
  courseTitle: courseTitle || '',
  fileUrl: cert.file_url,
  issuedAt: cert.issued_at
});

// Student-facing list of their own certificates.
const listStudentCertificates = async (lmsId, studentId) => {
  const certs = await findIssuedCertificatesByStudent(lmsId, studentId);
  return Promise.all(
    certs.map(async (cert) => {
      const course = await findCourseById(lmsId, cert.course_id);
      return serializeIssued(cert, course ? course.Title : '');
    })
  );
};

// Admin-facing list of all issued certificates for the LMS.
const listIssuedCertificates = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }
  await requirePermission(adminId, lmsId, 'manage_certificates');

  const certs = await findIssuedCertificatesByLMS(lmsId);
  return Promise.all(
    certs.map(async (cert) => {
      const course = await findCourseById(lmsId, cert.course_id);
      return {
        ...serializeIssued(cert, course ? course.Title : ''),
        studentId: String(cert.student_id)
      };
    })
  );
};

module.exports = {
  issueIfEligible,
  listStudentCertificates,
  listIssuedCertificates
};
