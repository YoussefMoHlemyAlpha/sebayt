/**
 * Student-facing domain-scoped routes (§8.10).
 *
 * All routes are mounted under /api/lms/:domain/...
 * This is a NEW routing pattern for student-facing endpoints where the LMS
 * is identified by its domain in the URL path.
 */

const express = require('express');
const createError = require('http-errors');
const router = express.Router({ mergeParams: true }); // mergeParams to access :domain
const { requireStudentAuth } = require('../middleware/studentAuth');
const { requireAuth } = require('../middleware/auth');

// Student Account services
const {
  getPublicLmsProfile,
  getRegistrationFields,
  registerStudent,
  loginStudent,
  updateStudentProfile
} = require('../services/studentService');

// Student Commerce services
const {
  applyCoupon,
  initiateCheckout,
  processPaymentWebhook
} = require('../services/studentCommerceService');

// Existing services for enrollment & extension
const { manualEnroll } = require('../services/enrollmentService');
const {
  submitExtensionRequest,
  reviewExtensionRequest
} = require('../services/extensionRequestService');

const { resolveLmsByDomain } = require('../services/studentService');
const { handleStudentUpload } = require('../utils/upload');

// ────────────────────────────────────────────
// §8.10.1 — Student Account
// ────────────────────────────────────────────

// GET /api/lms/:domain  — public LMS profile (no auth)
router.get('/', async (req, res, next) => {
  try {
    const data = await getPublicLmsProfile(req.params.domain);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/uploads  — public upload for registration file fields.
// Returns lightweight file metadata that the signup form sends back as the
// field's value; register-time validation re-checks type/size/count.
router.post('/uploads', handleStudentUpload, async (req, res, next) => {
  try {
    // Ensure the domain resolves to a real LMS before accepting an upload.
    await resolveLmsByDomain(req.params.domain);

    if (!req.file) {
      throw createError(400, 'No file was uploaded');
    }

    res.status(201).json({
      success: true,
      data: {
        url: `/uploads/${req.file.filename}`,
        name: req.file.originalname,
        size: req.file.size,
        mimetype: req.file.mimetype
      }
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/registration-fields
router.get('/registration-fields', async (req, res, next) => {
  try {
    const data = await getRegistrationFields(req.params.domain);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/register
router.post('/register', async (req, res, next) => {
  try {
    const data = await registerStudent(req.params.domain, req.body);

    res.status(201).json({ success: true, data });
  } catch (error) {
    // Attach validation errors if present
    if (error.validationErrors) {
      return res.status(error.status || 400).json({
        success: false,
        message: error.message,
        validationErrors: error.validationErrors
      });
    }
    next(error);
  }
});

// POST /api/lms/:domain/login
router.post('/login', async (req, res, next) => {
  try {
    const data = await loginStudent(req.params.domain, req.body);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/lms/:domain/students/me (auth required)
router.patch('/students/me', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await updateStudentProfile(
      req.studentId,
      req.lmsId,
      req.params.domain,
      req.body
    );

    res.json({ success: true, data });
  } catch (error) {
    if (error.validationErrors) {
      return res.status(error.status || 400).json({
        success: false,
        message: error.message,
        validationErrors: error.validationErrors
      });
    }
    next(error);
  }
});

// ────────────────────────────────────────────
// §8.10.2 — Enrollment & Commerce
// ────────────────────────────────────────────

// POST /api/lms/:domain/cart/apply-coupon
router.post('/cart/apply-coupon', async (req, res, next) => {
  try {
    const data = await applyCoupon(req.params.domain, req.body);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/checkout/initiate (auth required)
router.post('/checkout/initiate', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await initiateCheckout(
      req.studentId,
      req.lmsId,
      req.params.domain,
      req.body
    );

    const statusCode = data.status === 'completed' ? 201 : 200;
    res.status(statusCode).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/webhooks/payment/:gatewayType
router.post('/webhooks/payment/:gatewayType', async (req, res, next) => {
  try {
    const data = await processPaymentWebhook(
      req.params.domain,
      req.params.gatewayType,
      req.body,
      req.rawBody || req.body,
      req.headers['stripe-signature'] || req.headers['x-webhook-signature'] || ''
    );

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/enrollments/manual (admin auth required)
router.post('/enrollments/manual', requireAuth, async (req, res, next) => {
  try {
    // Resolve LMS_ID from domain
    const lms = await resolveLmsByDomain(req.params.domain);
    const payload = { ...req.body };
    const data = await manualEnroll(req.adminId, String(lms.LMS_ID), payload);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/enrollments/:id/request-extension (student auth required)
router.post('/enrollments/:id/request-extension', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await submitExtensionRequest(req.studentId, req.lmsId, {
      enrollmentId: req.params.id,
      ...req.body
    });

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/lms/:domain/enrollments/:id/extension-review (admin auth required)
router.patch('/enrollments/:id/extension-review', requireAuth, async (req, res, next) => {
  try {
    const lms = await resolveLmsByDomain(req.params.domain);
    const data = await reviewExtensionRequest(req.adminId, String(lms.LMS_ID), {
      requestId: req.params.id,
      ...req.body
    });

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
