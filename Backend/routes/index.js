const express = require('express');
const router = express.Router();

router.use('/lms-configurations', require('./lmsConfigurations'));
router.use('/lms-roles', require('./lmsRoles'));
router.use('/admins', require('./admins'));
router.use('/team', require('./team'));
router.use('/invitations', require('./invitations'));
router.use('/notifications', require('./notifications'));
router.use('/payment-gateways', require('./paymentGateways'));
router.use('/client-payment-gateways', require('./clientPaymentGateways'));
router.use('/students', require('./students'));
router.use('/student-transactions', require('./studentTransactions'));
router.use('/categories', require('./categories'));
router.use('/bundles', require('./bundles'));
router.use('/instructors', require('./instructors'));
router.use('/courses', require('./courses'));
router.use('/learning-outcomes', require('./learningOutcomes'));
router.use('/quizzes', require('./quizzes'));
router.use('/questions', require('./questions'));
router.use('/quiz-submissions', require('./quizSubmissions'));
router.use('/certificate-templates', require('./certificateTemplates'));
router.use('/mediafiles', require('./mediaFiles'));
router.use('/content', require('./content'));
router.use('/issued-certificates', require('./issuedCertificates'));
router.use('/monetization-plans', require('./monetizationPlans'));
router.use('/enrollments', require('./enrollments'));
router.use('/coupons', require('./coupons'));
router.use('/checkout', require('./checkout'));
router.use('/extension-requests', require('./extensionRequests'));

// Student-facing domain-scoped routes (§8.10)
router.use('/lms/:domain', require('./studentPortal'));

module.exports = router;
