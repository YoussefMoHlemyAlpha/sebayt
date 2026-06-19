const createError = require('http-errors');
const { findClientPaymentGatewayByLmsAndType } = require('../../models/clientPaymentGateway');
const { decrypt } = require('../../utils/encryption');
const MockAdapter = require('./mockAdapter');
const StripeAdapter = require('./stripeAdapter');

/**
 * Payment Gateway Factory (Strategy Pattern).
 *
 * Reads a tenant's ClientPaymentGateway config from MongoDB, decrypts
 * credentials, and returns the correct provider adapter at runtime.
 *
 * SANDBOX MODE (Constraint 4):
 * When PAYMENT_SANDBOX_MODE=true (env var), ALL tenants are routed through
 * the MockAdapter regardless of their configured gateway type. This is a
 * GLOBAL flag, not per-tenant. Documented limitation: there is no per-tenant
 * sandbox toggle.
 */

// Registry mapping gateway type names to adapter classes.
// Extend this map when adding new gateway integrations.
const ADAPTER_REGISTRY = {
  Stripe: StripeAdapter
  // Paymob: PaymobAdapter,
  // PayPal: PayPalAdapter,
};

const isSandboxMode = () => {
  return process.env.PAYMENT_SANDBOX_MODE === 'true';
};

/**
 * Get a ready-to-use adapter instance for a tenant's configured gateway.
 * @param {string} lmsId - Tenant LMS ID.
 * @param {string} gatewayType - The gateway type name (must match paymentGateway.Name).
 * @returns {Promise<BaseAdapter>} An adapter instance with decrypted credentials.
 */
const getAdapter = async (lmsId, gatewayType) => {
  // In sandbox mode, return a mock adapter with dummy credentials.
  if (isSandboxMode()) {
    return new MockAdapter({ sandbox: true });
  }

  const clientGateway = await findClientPaymentGatewayByLmsAndType(lmsId, gatewayType);

  if (!clientGateway) {
    throw createError(400, `Gateway "${gatewayType}" is not configured for this LMS`);
  }

  if (!clientGateway.isActive) {
    throw createError(400, `Gateway "${gatewayType}" is not active`);
  }

  // Decrypt stored credentials.
  let credentials;
  try {
    credentials = decrypt(clientGateway.credentials);
  } catch (error) {
    throw createError(500, 'Failed to decrypt gateway credentials');
  }

  const AdapterClass = ADAPTER_REGISTRY[gatewayType];

  if (!AdapterClass) {
    throw createError(400, `No adapter implementation found for gateway type "${gatewayType}"`);
  }

  return new AdapterClass(credentials);
};

/**
 * Build an adapter directly from a resolved ClientPaymentGateway document
 * (Decision 40 — the caller has already joined by _id, so no name re-lookup).
 * The adapter class is still keyed by the catalog name (GatewayType), which is
 * the denormalized PaymentGateway.Name stored on the client gateway.
 * @param {object} clientGateway - a ClientPaymentGateway doc (must be active).
 * @returns {Promise<BaseAdapter>}
 */
const getAdapterForClientGateway = async (clientGateway) => {
  if (isSandboxMode()) {
    return new MockAdapter({ sandbox: true });
  }

  if (!clientGateway) {
    throw createError(400, 'No payment gateway selected');
  }

  if (!clientGateway.isActive) {
    throw createError(400, 'The selected payment gateway is not active');
  }

  let credentials;
  try {
    credentials = decrypt(clientGateway.credentials);
  } catch (error) {
    throw createError(500, 'Failed to decrypt gateway credentials');
  }

  const AdapterClass = ADAPTER_REGISTRY[clientGateway.GatewayType];
  if (!AdapterClass) {
    throw createError(400, `No adapter implementation found for gateway "${clientGateway.GatewayType}"`);
  }

  return new AdapterClass(credentials);
};

/**
 * Validate credentials for a gateway type. Uses the correct adapter's
 * validateCredentials method, or falls back to a non-empty check.
 */
const validateCredentials = async (gatewayType, credentials) => {
  if (isSandboxMode()) {
    // In sandbox mode, accept any non-empty credentials object.
    return Boolean(credentials && typeof credentials === 'object' && Object.keys(credentials).length > 0);
  }

  const AdapterClass = ADAPTER_REGISTRY[gatewayType];

  if (AdapterClass) {
    const adapter = new AdapterClass(credentials);
    return adapter.validateCredentials(credentials);
  }

  // Fallback for unregistered adapters: non-empty check.
  return Boolean(credentials && typeof credentials === 'object' && Object.keys(credentials).length > 0);
};

module.exports = {
  getAdapter,
  getAdapterForClientGateway,
  validateCredentials,
  isSandboxMode,
  ADAPTER_REGISTRY
};
