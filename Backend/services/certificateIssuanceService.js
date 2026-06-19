/**
 * Certificate issuance & lifecycle (FR-22, Decisions 27–29).
 *
 * `issueIfEligible` runs when a course reaches 100% completion: if the course
 * has an assigned template and the student has no live certificate yet, it
 * renders a PDF and stores a tracked IssuedCertificate record. Issuance is an
 * immutable snapshot (Decision 27), carries a unique public verification serial
 * + QR (Decision 28), and tracks its status with admin issue/re-issue/revoke/
 * retry controls (Decision 29).
 */

const createError = require('http-errors');
const QRCode = require('qrcode');
const { findCourseById } = require('../models/courseModel');
const { findProgress } = require('../models/courseProgress');
const { findStudentById } = require('../models/student');
const { findCertificateTemplateById } = require('../models/certificateTemplate');
const { findLmsConfigurationById } = require('../models/lmsConfiguration');
const {
  createIssuedCertificate,
  findActiveIssuedCertByStudentAndCourse,
  findIssuedCertificatesByStudent,
  findIssuedCertificatesByLMS,
  findIssuedCertificateById,
  findIssuedCertificateBySerial,
  updateIssuedCertificate
} = require('../models/issuedCertificate');
const { requirePermission } = require('./accessService');
const { tryNotifyStudent } = require('./notificationService');
const { generateCertificatePdf, isQrField } = require('../utils/certificatePdf');
const { generateSerial } = require('../utils/certificateSerial');
const { writeProtected } = require('../utils/storage');
const { signContentUrl } = require('../utils/signedContentUrl');

const normalizeKey = (key) => String(key || '').toLowerCase().replace(/[^a-z]/g, '');

const formatDate = (date) =>
  date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

// Build the text values object keyed by each template field's exact field_key.
const buildFieldValues = (template, { studentName, courseTitle, instructorName, issuedAt, serial }) => {
  const placeholders = {
    studentname: studentName,
    coursetitle: courseTitle,
    instructorname: instructorName,
    issuingdate: formatDate(issuedAt),
    issuedate: formatDate(issuedAt),
    date: formatDate(issuedAt),
    certificateid: serial,
    certid: serial,
    serial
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

// Build the public verification URL for a tenant's certificate (Decision 28).
// Non-HTTPS-assuming per the SSL-deferred guidance: defaults to a localhost
// storefront. Configure via STOREFRONT_PROTOCOL + STOREFRONT_BASE_DOMAIN.
const buildVerifyUrl = (lmsDomain, serial) => {
  const protocol = process.env.STOREFRONT_PROTOCOL || 'http';
  const base = process.env.STOREFRONT_BASE_DOMAIN || 'localhost:3000';
  const host = lmsDomain ? `${lmsDomain}.${base}` : base;
  return `${protocol}://${host}/verify/${serial}`;
};

// Generate a PNG buffer for any QR field present on the template.
const buildQrImages = async (template, verifyUrl) => {
  const images = {};
  const qrFields = (template.certificateFields || []).filter(isQrField);
  if (!qrFields.length) {
    return images;
  }
  const png = await QRCode.toBuffer(verifyUrl, { type: 'png', margin: 1, width: 512 });
  qrFields.forEach((field) => {
    images[field.field_key] = png;
  });
  return images;
};

/**
 * Render the PDF and persist a tracked IssuedCertificate. Snapshots all field
 * values at issuance (Decision 27). On render/write failure, records a `failed`
 * row instead of throwing (Decision 29). Returns the created record.
 *
 * `existing` (optional) is a prior `failed` record to update in place (retry).
 */
const renderAndPersist = async ({ lmsId, studentId, courseId, course, template, student, issuedBy = null, existing = null }) => {
  const issuedAt = new Date();
  const serial = generateSerial();
  const lms = await findLmsConfigurationById(lmsId);
  const verifyUrl = buildVerifyUrl(lms && lms.subdomain, serial);

  const holderName = (student && student.name) || 'Student';
  const courseTitle = (course && course.Title) || 'Course';
  const instructorName = course && course.Instructor_ID ? course.Instructor_ID.Name || '' : '';

  const baseSnapshot = {
    LMS_ID: lmsId,
    certificate_Id: template._id,
    student_id: studentId,
    course_id: courseId,
    serial,
    holder_name: holderName,
    course_title: courseTitle,
    instructor_name: instructorName,
    verify_url: verifyUrl,
    issued_by: issuedBy,
    issued_at: issuedAt
  };

  try {
    const values = buildFieldValues(template, {
      studentName: holderName,
      courseTitle,
      instructorName,
      issuedAt,
      serial
    });
    const images = await buildQrImages(template, verifyUrl);

    const pdfBytes = await generateCertificatePdf(template, values, images);
    const filename = `${Date.now()}-certificate-${courseId}.pdf`;
    // Decision 44 — cert PDFs are student-private: store in protected storage,
    // never the public /uploads path. file_url holds the bare storage key.
    const fileKey = writeProtected(filename, Buffer.from(pdfBytes));

    const doc = {
      ...baseSnapshot,
      file_url: fileKey,
      status: 'issued',
      error_message: null
    };

    if (existing) {
      return updateIssuedCertificate(lmsId, existing._id, doc);
    }
    return createIssuedCertificate(doc);
  } catch (error) {
    const failure = {
      ...baseSnapshot,
      status: 'failed',
      error_message: error.message || 'Certificate render failed'
    };
    if (existing) {
      return updateIssuedCertificate(lmsId, existing._id, failure);
    }
    return createIssuedCertificate(failure);
  }
};

// Load course + template + student for a (lms, student, course); returns null
// pieces the caller can guard on.
const loadIssuanceContext = async (lmsId, studentId, courseId) => {
  const course = await findCourseById(lmsId, courseId);
  if (!course || !course.Certificate_Template_ID) {
    return { course: null, template: null, student: null };
  }
  const templateId = course.Certificate_Template_ID._id || course.Certificate_Template_ID;
  const template = await findCertificateTemplateById(lmsId, templateId);
  const student = await findStudentById(studentId);
  return { course, template, student };
};

/**
 * Issue a certificate for a completed course, if eligible. Idempotent: returns
 * the existing live certificate if already issued; returns null if not eligible.
 */
const issueIfEligible = async (lmsId, studentId, courseId) => {
  const progress = await findProgress(lmsId, studentId, courseId);
  if (!progress || !progress.completed) {
    return null;
  }

  const existing = await findActiveIssuedCertByStudentAndCourse(lmsId, studentId, courseId);
  if (existing && existing.status === 'issued') {
    return existing;
  }

  const { course, template, student } = await loadIssuanceContext(lmsId, studentId, courseId);
  if (!course || !template) {
    return null;
  }

  // Retry a prior failed record in place; otherwise create fresh.
  const cert = await renderAndPersist({
    lmsId,
    studentId,
    courseId,
    course,
    template,
    student,
    existing: existing && existing.status === 'failed' ? existing : null
  });
  await notifyCertificateIssued(lmsId, cert);
  return cert;
};

// Notify the student a certificate was issued (Decision 42). Best-effort, and
// only fires for a successfully rendered ('issued') certificate.
const notifyCertificateIssued = async (lmsId, cert) => {
  if (!cert || cert.status !== 'issued') {
    return;
  }
  await tryNotifyStudent({
    recipientStudentId: cert.student_id,
    lmsId,
    type: 'certificate_issued',
    title: 'Certificate issued',
    message: `Your certificate for "${cert.course_title || 'your course'}" is ready.`,
    data: { certificateId: String(cert._id), serial: cert.serial, link: '/certificates' }
  });
};

const serializeIssued = (cert) => ({
  id: String(cert._id),
  courseId: String(cert.course_id),
  courseTitle: cert.course_title || '',
  serial: cert.serial || '',
  status: cert.status || 'issued',
  // Decision 44 — the PDF is served only through the signed, access-checked
  // delivery route, never a public path.
  fileUrl: cert.status === 'issued' && cert.file_url ? signContentUrl('certificate', cert._id).url : '',
  verifyUrl: cert.verify_url || '',
  issuedAt: cert.issued_at
});

// Student-facing list of their own certificates.
const listStudentCertificates = async (lmsId, studentId) => {
  const certs = await findIssuedCertificatesByStudent(lmsId, studentId);
  return certs
    .filter((cert) => cert.status !== 'superseded')
    .map((cert) => serializeIssued(cert));
};

// Admin-facing list of all issued certificates for the LMS.
const listIssuedCertificates = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }
  await requirePermission(adminId, lmsId, 'manage_certificates');

  const certs = await findIssuedCertificatesByLMS(lmsId);
  return certs.map((cert) => ({
    ...serializeIssued(cert),
    studentId: String(cert.student_id),
    holderName: cert.holder_name || '',
    instructorName: cert.instructor_name || '',
    errorMessage: cert.error_message || '',
    revokeReason: cert.revoke_reason || '',
    issuedBy: cert.issued_by ? String(cert.issued_by) : null
  }));
};

// Admin: manually issue a certificate (eligibility override, Decision 29).
const manualIssue = async (adminId, lmsId, studentId, courseId) => {
  if (!lmsId || !studentId || !courseId) {
    throw createError(400, 'lmsId, studentId and courseId are required');
  }
  await requirePermission(adminId, lmsId, 'manage_certificates');

  const existing = await findActiveIssuedCertByStudentAndCourse(lmsId, studentId, courseId);
  if (existing && existing.status === 'issued') {
    return serializeIssued(existing);
  }

  const { course, template, student } = await loadIssuanceContext(lmsId, studentId, courseId);
  if (!course) {
    throw createError(404, 'Course not found');
  }
  if (!template) {
    throw createError(400, 'Course has no certificate template assigned');
  }

  const cert = await renderAndPersist({
    lmsId,
    studentId,
    courseId,
    course,
    template,
    student,
    issuedBy: adminId,
    existing: existing && existing.status === 'failed' ? existing : null
  });
  await notifyCertificateIssued(lmsId, cert);
  return serializeIssued(cert);
};

// Admin: re-issue — supersede the prior record and render a fresh one (Decision 27).
const reissueCertificate = async (adminId, lmsId, certId) => {
  await requirePermission(adminId, lmsId, 'manage_certificates');

  const prior = await findIssuedCertificateById(lmsId, certId);
  if (!prior) {
    throw createError(404, 'Certificate not found');
  }

  const { course, template, student } = await loadIssuanceContext(
    lmsId,
    prior.student_id,
    prior.course_id
  );
  if (!course || !template) {
    throw createError(400, 'Course or certificate template is no longer available');
  }

  const fresh = await renderAndPersist({
    lmsId,
    studentId: prior.student_id,
    courseId: prior.course_id,
    course,
    template,
    student,
    issuedBy: adminId
  });

  await updateIssuedCertificate(lmsId, prior._id, {
    status: 'superseded',
    superseded_by: fresh._id
  });

  return serializeIssued(fresh);
};

// Admin: revoke — invalidate the certificate's verification (file retained).
const revokeCertificate = async (adminId, lmsId, certId, reason) => {
  await requirePermission(adminId, lmsId, 'manage_certificates');

  const cert = await findIssuedCertificateById(lmsId, certId);
  if (!cert) {
    throw createError(404, 'Certificate not found');
  }

  const updated = await updateIssuedCertificate(lmsId, certId, {
    status: 'revoked',
    revoked_at: new Date(),
    revoked_by: adminId,
    revoke_reason: reason || ''
  });

  // Notify the student their certificate was revoked (Decision 42 — D29).
  await tryNotifyStudent({
    recipientStudentId: cert.student_id,
    lmsId,
    type: 'certificate_revoked',
    title: 'Certificate revoked',
    message: reason
      ? `Your certificate for "${cert.course_title || 'your course'}" was revoked: ${reason}`
      : `Your certificate for "${cert.course_title || 'your course'}" was revoked.`,
    data: { certificateId: String(cert._id), serial: cert.serial, link: '/certificates' }
  });

  return serializeIssued(updated);
};

// Admin: retry a failed issuance in place (Decision 29).
const retryCertificate = async (adminId, lmsId, certId) => {
  await requirePermission(adminId, lmsId, 'manage_certificates');

  const cert = await findIssuedCertificateById(lmsId, certId);
  if (!cert) {
    throw createError(404, 'Certificate not found');
  }
  if (cert.status !== 'failed') {
    throw createError(409, 'Only a failed certificate can be retried');
  }

  const { course, template, student } = await loadIssuanceContext(
    lmsId,
    cert.student_id,
    cert.course_id
  );
  if (!course || !template) {
    throw createError(400, 'Course or certificate template is no longer available');
  }

  const updated = await renderAndPersist({
    lmsId,
    studentId: cert.student_id,
    courseId: cert.course_id,
    course,
    template,
    student,
    issuedBy: cert.issued_by || null,
    existing: cert
  });
  return serializeIssued(updated);
};

// Public: verify a certificate by serial (Decision 28). Returns only safe
// fields — no PII beyond holder name, course and date.
const verifyCertificate = async (lmsId, serial) => {
  const cert = await findIssuedCertificateBySerial(lmsId, serial);
  if (!cert || cert.status === 'superseded') {
    return { status: 'not_found' };
  }
  if (cert.status === 'revoked') {
    return {
      status: 'revoked',
      holderName: cert.holder_name || '',
      courseTitle: cert.course_title || '',
      issuedAt: cert.issued_at,
      serial: cert.serial
    };
  }
  if (cert.status !== 'issued') {
    // pending/failed certs are not publicly verifiable yet.
    return { status: 'not_found' };
  }
  return {
    status: 'valid',
    holderName: cert.holder_name || '',
    courseTitle: cert.course_title || '',
    instructorName: cert.instructor_name || '',
    issuedAt: cert.issued_at,
    serial: cert.serial
  };
};

module.exports = {
  issueIfEligible,
  listStudentCertificates,
  listIssuedCertificates,
  manualIssue,
  reissueCertificate,
  revokeCertificate,
  retryCertificate,
  verifyCertificate
};
