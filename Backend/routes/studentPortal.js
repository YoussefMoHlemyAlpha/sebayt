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
const { requireStudentAuth, optionalStudentAuth } = require('../middleware/studentAuth');
const { requireAuth } = require('../middleware/auth');

// Student Account services
const {
  getPublicLmsProfile,
  getRegistrationFields,
  registerStudent,
  loginStudent,
  getStudentProfile,
  getProfileStatus,
  updateStudentProfile
} = require('../services/studentService');

// Student Commerce services
const {
  applyCoupon,
  listCheckoutGateways,
  validateCheckout,
  initiateCheckout,
  enrollFree,
  getOrderHistory,
  processPaymentWebhook
} = require('../services/studentCommerceService');

// Public storefront catalog
const {
  listCatalog,
  getCourseDetail,
  getInstructorDetail,
  getBundleDetail,
  getCategoryDetail,
  getPricing
} = require('../services/catalogService');

// Server-persisted cart
const cartService = require('../services/cartService');

// Existing services for enrollment & extension
const { manualEnroll } = require('../services/enrollmentService');
const {
  submitExtensionRequest,
  reviewExtensionRequest,
  listStudentExtensionRequests
} = require('../services/extensionRequestService');

const { resolveLmsByDomain } = require('../services/studentService');
const { handleStudentUpload } = require('../utils/upload');

// Student notification center (Feature 9 — Decisions 41–43)
const {
  listStudentNotifications,
  studentUnreadCount,
  markStudentRead,
  markAllStudentRead,
  dismissStudent
} = require('../services/notificationService');

// Learning (course player, quiz taking) + certificates
const {
  listMyCourses,
  getCourseForLearning,
  getSectionContentUrl,
  updateSectionProgress,
  startQuizAttempt,
  submitQuizAttempt,
  startStandaloneQuizAttempt,
  submitStandaloneQuizAttempt,
  listMyQuizzes,
  getQuizResult
} = require('../services/learningService');
const {
  listStudentCertificates,
  verifyCertificate
} = require('../services/certificateIssuanceService');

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

// ────────────────────────────────────────────
// Storefront catalog (public; personalised when a student token is present)
// ────────────────────────────────────────────

// GET /api/lms/:domain/catalog — full catalog (courses, bundles, categories, platform)
router.get('/catalog', optionalStudentAuth, async (req, res, next) => {
  try {
    const data = await listCatalog(req.params.domain, req.studentId, req.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/pricing — platform subscription plans
router.get('/pricing', optionalStudentAuth, async (req, res, next) => {
  try {
    const data = await getPricing(req.params.domain, req.studentId, req.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/bundles/:bundleId — bundle detail + buy
router.get('/bundles/:bundleId', optionalStudentAuth, async (req, res, next) => {
  try {
    const data = await getBundleDetail(req.params.domain, req.params.bundleId, req.studentId, req.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/categories/:categoryId — category detail + buy
router.get('/categories/:categoryId', optionalStudentAuth, async (req, res, next) => {
  try {
    const data = await getCategoryDetail(req.params.domain, req.params.categoryId, req.studentId, req.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/courses/:courseId — course detail + buy + upsell
// (distinct from /courses/:courseId/learn below, which is the auth-gated player)
router.get('/courses/:courseId', optionalStudentAuth, async (req, res, next) => {
  try {
    const data = await getCourseDetail(req.params.domain, req.params.courseId, req.studentId, req.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.get('/instructors/:instructorId', optionalStudentAuth, async (req, res, next) => {
  try {
    const data = await getInstructorDetail(
      req.params.domain,
      req.params.instructorId,
      req.studentId,
      req.lmsId
    );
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

// GET /api/lms/:domain/students/me (auth required)
router.get('/students/me', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await getStudentProfile(
      req.studentId,
      req.lmsId,
      req.params.domain
    );

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/students/me/profile-status — missing-required check (Decision 35)
router.get('/students/me/profile-status', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await getProfileStatus(req.studentId, req.lmsId, req.params.domain);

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

// GET /api/lms/:domain/checkout/gateways — active payment gateways for the storefront
router.get('/checkout/gateways', async (req, res, next) => {
  try {
    const data = await listCheckoutGateways(req.params.domain);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// ── Server-persisted cart (Decision 3) ──

// GET /api/lms/:domain/cart
router.get('/cart', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await cartService.getCart(req.lmsId, req.studentId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/cart/items  { monetizationPlanId }
router.post('/cart/items', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await cartService.addItem(req.lmsId, req.studentId, req.body && req.body.monetizationPlanId);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/lms/:domain/cart/items/:planId
router.delete('/cart/items/:planId', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await cartService.removeItem(req.lmsId, req.studentId, req.params.planId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/lms/:domain/cart  (clear)
router.delete('/cart', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await cartService.clear(req.lmsId, req.studentId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/cart/validate  { couponName? }  → diff (Decision 6)
router.post('/cart/validate', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await cartService.validateCart(req.lmsId, req.studentId, req.params.domain, {
      couponName: req.body && req.body.couponName
    });

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/checkout/validate  { items, couponName? } → diff (express buy-now)
router.post('/checkout/validate', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await validateCheckout(req.studentId, req.lmsId, req.params.domain, req.body);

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
    // Decision 6 — a dirty cart returns 409 with the structured diff.
    if (error.diff) {
      return res.status(409).json({ success: false, message: error.message, diff: error.diff });
    }
    next(error);
  }
});

// POST /api/lms/:domain/checkout/free (auth required) — price-0 instant enrol
router.post('/checkout/free', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await enrollFree(req.studentId, req.lmsId, req.params.domain, req.body);

    res.status(201).json({ success: true, data });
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

// ────────────────────────────────────────────
// Learning — course player, progress, quizzes (student auth)
// ────────────────────────────────────────────

// GET /api/lms/:domain/me/courses — courses the student can access + progress
router.get('/me/courses', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await listMyCourses(req.lmsId, req.studentId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/me/extension-requests — student's own extension requests + status
router.get('/me/extension-requests', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await listStudentExtensionRequests(req.lmsId, req.studentId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/me/orders — student order history / receipts (Decision 10)
router.get('/me/orders', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await getOrderHistory(req.studentId, req.lmsId, req.params.domain);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/me/certificates — issued certificates for this student
router.get('/me/certificates', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await listStudentCertificates(req.lmsId, req.studentId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// ────────────────────────────────────────────
// Student notification center (Feature 9 — Decisions 41–43)
// ────────────────────────────────────────────

// GET /api/lms/:domain/me/notifications — this student's notifications
router.get('/me/notifications', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await listStudentNotifications(req.studentId, req.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/me/notifications/unread-count
router.get('/me/notifications/unread-count', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await studentUnreadCount(req.studentId, req.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/me/notifications/read-all
router.post('/me/notifications/read-all', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await markAllStudentRead(req.studentId, req.lmsId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/me/notifications/:id/read
router.post('/me/notifications/:id/read', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await markStudentRead(req.studentId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/lms/:domain/me/notifications/:id — dismiss
router.delete('/me/notifications/:id', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await dismissStudent(req.studentId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/verify/:serial — public certificate verification (Decision 28)
router.get('/verify/:serial', async (req, res, next) => {
  try {
    const lms = await resolveLmsByDomain(req.params.domain);
    const data = await verifyCertificate(lms._id, req.params.serial);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/me/quiz-submissions/:id — quiz result + per-LO feedback
router.get('/me/quiz-submissions/:id', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await getQuizResult(req.lmsId, req.studentId, req.params.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/courses/:courseId/learn — access-gated course content
router.get('/courses/:courseId/learn', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await getCourseForLearning(req.lmsId, req.studentId, req.params.courseId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// GET /api/lms/:domain/courses/:courseId/sections/:sectionId/content-url
// Decision 44 — refresh a section's signed content URL (mid-playback expiry).
router.get(
  '/courses/:courseId/sections/:sectionId/content-url',
  requireStudentAuth,
  async (req, res, next) => {
    try {
      const data = await getSectionContentUrl(
        req.lmsId,
        req.studentId,
        req.params.courseId,
        req.params.sectionId
      );

      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/lms/:domain/courses/:courseId/sections/:sectionId/progress
router.post(
  '/courses/:courseId/sections/:sectionId/progress',
  requireStudentAuth,
  async (req, res, next) => {
    try {
      const data = await updateSectionProgress(
        req.lmsId,
        req.studentId,
        req.params.courseId,
        req.params.sectionId,
        req.body
      );

      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/lms/:domain/courses/:courseId/sections/:sectionId/quiz/start
router.post(
  '/courses/:courseId/sections/:sectionId/quiz/start',
  requireStudentAuth,
  async (req, res, next) => {
    try {
      const data = await startQuizAttempt(
        req.lmsId,
        req.studentId,
        req.params.courseId,
        req.params.sectionId
      );

      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/lms/:domain/courses/:courseId/sections/:sectionId/quiz/submit
router.post(
  '/courses/:courseId/sections/:sectionId/quiz/submit',
  requireStudentAuth,
  async (req, res, next) => {
    try {
      const data = await submitQuizAttempt(
        req.lmsId,
        req.studentId,
        req.params.courseId,
        req.params.sectionId,
        req.body
      );

      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/lms/:domain/me/quizzes — all quizzes the student can take (course + standalone)
router.get('/me/quizzes', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await listMyQuizzes(req.lmsId, req.studentId);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/quizzes/:quizId/start — start a standalone quiz attempt
router.post('/quizzes/:quizId/start', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await startStandaloneQuizAttempt(req.lmsId, req.studentId, req.params.quizId);

    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// POST /api/lms/:domain/quizzes/:quizId/submit — submit a standalone quiz attempt
router.post('/quizzes/:quizId/submit', requireStudentAuth, async (req, res, next) => {
  try {
    const data = await submitStandaloneQuizAttempt(
      req.lmsId,
      req.studentId,
      req.params.quizId,
      req.body
    );

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
