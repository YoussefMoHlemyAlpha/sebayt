/**
 * Admin-initiated refunds (Feature 1, Decision 9).
 *
 * No self-serve refunds. An admin refunds a single studentTransaction row (each
 * cart item is its own row sharing a GatewayTransactionID, so multi-item carts
 * refund per item). A refund:
 *   1. marks the original row `refunded`,
 *   2. writes a negative-amount `reversal` row (audit trail, FR-32),
 *   3. revokes the enrollment(s) the purchase granted (sets Expires_At to the past),
 *   4. RETAINS any issued certificate (a legitimately earned credential stays valid).
 */

const createError = require('http-errors');
const { requirePermission } = require('./accessService');
const {
  findTransactionById,
  markTransactionRefunded,
  createReversalTransaction
} = require('../models/studentTransaction');
const { findEnrollmentsByPlan, expireEnrollment } = require('../models/enrollment');
const { getAdapter } = require('./paymentGateways');
const { notifyAdmins, tryNotifyStudent } = require('./notificationService');

const refundTransaction = async (adminId, lmsId, transactionId, { reason } = {}) => {
  if (!lmsId || !transactionId) {
    throw createError(400, 'lmsId and transactionId are required');
  }

  await requirePermission(adminId, lmsId, 'manage_payments');

  const txn = await findTransactionById(transactionId);
  if (!txn || String(txn.LMS_ID) !== String(lmsId)) {
    throw createError(404, 'Transaction not found');
  }
  if (txn.status === 'refunded') {
    throw createError(409, 'This transaction has already been refunded');
  }
  if (txn.status === 'reversal') {
    throw createError(400, 'A reversal row cannot itself be refunded');
  }

  // Best-effort gateway-side refund (only if the adapter implements it). Off-platform
  // / manual refunds remain the fallback until real Stripe refunds land.
  if (txn.GatewayType && txn.GatewayType !== 'free') {
    try {
      const adapter = await getAdapter(lmsId, txn.GatewayType);
      if (adapter && typeof adapter.refund === 'function') {
        await adapter.refund(txn.GatewayTransactionID, txn.amountSpent, txn.Currency);
      }
    } catch {
      // Gateway refund unavailable — proceed with on-platform reversal + revocation.
    }
  }

  await markTransactionRefunded(transactionId, { reason });
  const reversal = await createReversalTransaction(txn, { reason });

  // Revoke access granted by this specific purchase.
  const enrollments = await findEnrollmentsByPlan(lmsId, txn.Student_ID, txn.monetizationPlanID);
  for (const enrollment of enrollments) {
    await expireEnrollment(enrollment._id);
  }

  // Notify admins (operational visibility) and the student whose purchase was
  // refunded (Decision 42 — "Refund issued → Student"). Both best-effort.
  const refundData = {
    transactionId: String(txn._id),
    reversalId: String(reversal._id),
    studentId: txn.Student_ID
  };
  await notifyAdmins(lmsId, {
    type: 'refund',
    title: 'Refund issued',
    message: `A transaction of ${txn.Currency} ${txn.amountSpent} was refunded.`,
    data: refundData
  });
  await tryNotifyStudent({
    recipientStudentId: txn.Student_ID,
    lmsId,
    type: 'refund',
    title: 'Refund issued',
    message: `Your payment of ${txn.Currency} ${txn.amountSpent} has been refunded. Access granted by this purchase was revoked.`,
    data: { ...refundData, link: '/orders' }
  });

  return {
    transactionId: String(txn._id),
    reversalId: String(reversal._id),
    revokedEnrollments: enrollments.length,
    status: 'refunded'
  };
};

module.exports = { refundTransaction };
