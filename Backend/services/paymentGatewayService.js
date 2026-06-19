const createError = require('http-errors');
const { requirePermission } = require('./accessService');
const {
  findAllPaymentGateways,
  findPaymentGatewayByName,
  findPaymentGatewayById
} = require('../models/paymentGateway');
const {
  findClientPaymentGatewaysByLms,
  findClientPaymentGatewayByLmsAndType,
  upsertClientPaymentGateway,
  findActiveGatewaysByLms,
  ClientPaymentGateway
} = require('../models/clientPaymentGateway');
const { encrypt, decrypt, maskCredentials } = require('../utils/encryption');
const { validateCredentials: validateViaFactory } = require('./paymentGateways');

/**
 * FR-31 — Modular Payment Gateways.
 *
 * GATEWAY MATCHING: clientPaymentGateway.GatewayType (string) is matched
 * against paymentGateway.Name (exact string match) to retrieve Required_Fields
 * and Logo for the admin UI.
 *
 * WARNING: paymentGateway.Name serves as both display name and join key.
 * If a gateway name is changed in seed data, existing client configs break.
 * Recommend adding a separate slug field in a future task.
 */

/**
 * List all available gateway types (seed data).
 */
const listAvailableGateways = async () => {
  const gateways = await findAllPaymentGateways();
  return gateways.map((g) => ({
    id: g._id,
    name: g.Name,
    logo: g.Logo,
    requiredFields: g.Required_Fields || []
  }));
};

/**
 * Op 8.9.5.3 — Configure a payment gateway for a tenant.
 *
 * Steps:
 * 1. RBAC check (manage_payments).
 * 2. Validate gatewayType matches a PaymentGateway.Name.
 * 3. Validate credentials (adapter validateCredentials() or non-empty check).
 * 4. Encrypt credentials (AES-256-GCM).
 * 5. Upsert ClientPaymentGateway, set isActive = true.
 */
const configureGateway = async (adminId, lmsId, data) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_payments');

  const payload = data || {};
  const gatewayType = payload.gatewayType;
  const credentials = payload.credentials;

  if (!gatewayType) {
    throw createError(400, 'gatewayType is required');
  }

  if (!credentials || typeof credentials !== 'object' || Object.keys(credentials).length === 0) {
    throw createError(400, 'credentials must be a non-empty object');
  }

  // Validate that the gateway type exists in seed data.
  const seedGateway = await findPaymentGatewayByName(gatewayType);
  if (!seedGateway) {
    throw createError(404, `Gateway type "${gatewayType}" is not recognized`);
  }

  // --- Merge with existing credentials if any ---
  let mergedCredentials = { ...credentials };
  const existingConfig = await findClientPaymentGatewayByLmsAndType(lmsId, gatewayType);
  
  if (existingConfig && existingConfig.credentials) {
    try {
      const existingPlainCreds = decrypt(existingConfig.credentials);
      for (const [key, val] of Object.entries(existingPlainCreds)) {
        if (mergedCredentials[key] === undefined || mergedCredentials[key] === '') {
          // If the user left it empty or didn't send it, keep the existing value
          mergedCredentials[key] = val;
        }
      }
    } catch (e) {
      console.error('Failed to decrypt existing credentials for merge', e);
    }
  }

  // Validate credentials via the adapter (real test call or format check).
  const isValid = await validateViaFactory(gatewayType, mergedCredentials);
  if (!isValid) {
    throw createError(400, 'Credential validation failed. Please check your credentials.');
  }

  // Encrypt credentials at rest (Constraint 3).
  const encryptedCredentials = encrypt(mergedCredentials);

  // Upsert — if a config already exists for this LMS + gateway type, update it.
  // Store the stable catalog _id alongside the denormalized name (Decision 40).
  const clientGateway = await upsertClientPaymentGateway(lmsId, gatewayType, {
    LMS_ID: lmsId,
    PaymentGateway_ID: seedGateway._id,
    GatewayType: gatewayType,
    isActive: true,
    credentials: encryptedCredentials
  });

  return {
    id: clientGateway._id,
    lmsId: clientGateway.LMS_ID,
    gatewayType: clientGateway.GatewayType,
    isActive: clientGateway.isActive,
    // Return masked credentials — never raw values after save.
    credentials: maskCredentials(mergedCredentials)
  };
};

/**
 * Get configured gateways for an LMS (admin view — masked credentials).
 */
const getConfiguredGateways = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_payments');

  const gateways = await findClientPaymentGatewaysByLms(lmsId);

  return gateways.map((g) => {
    let maskedCreds = {};
    try {
      const plainCreds = decrypt(g.credentials);
      maskedCreds = maskCredentials(plainCreds);
    } catch {
      // If decryption fails (e.g. key rotation), show empty mask.
      maskedCreds = {};
    }

    return {
      id: g._id,
      lmsId: g.LMS_ID,
      gatewayType: g.GatewayType,
      isActive: g.isActive,
      credentials: maskedCreds
    };
  });
};

/**
 * Get active gateways for student checkout (no credentials exposed).
 * The catalog is joined by `PaymentGateway_ID` (Decision 40), falling back to
 * the legacy name match for any not-yet-migrated rows. Returns the client
 * gateway `id` (what the storefront sends back at checkout) plus the display
 * name + logo (Decision 38 — picker shows logo + label).
 */
const getActiveGatewaysForCheckout = async (lmsId) => {
  const clientGateways = await findActiveGatewaysByLms(lmsId);
  const seedGateways = await findAllPaymentGateways();
  const byId = new Map(seedGateways.map((g) => [String(g._id), g]));
  const byName = new Map(seedGateways.map((g) => [g.Name, g]));

  return clientGateways.map((g) => {
    const seed =
      (g.PaymentGateway_ID && byId.get(String(g.PaymentGateway_ID))) || byName.get(g.GatewayType);
    return {
      id: String(g._id),
      paymentGatewayId: seed ? String(seed._id) : null,
      gatewayType: g.GatewayType,
      name: seed ? seed.Name : g.GatewayType,
      logo: seed ? seed.Logo : null
    };
  });
};

/**
 * Resolve the active ClientPaymentGateway a checkout should charge (Decision
 * 38/40). Prefers the stable `gatewayId` (client gateway _id) the storefront
 * sends; falls back to a `gatewayType` name match for back-compat. Throws 400
 * if no matching active gateway exists.
 */
const resolveActiveGateway = async (lmsId, { gatewayId, gatewayType } = {}) => {
  const active = await findActiveGatewaysByLms(lmsId);

  let selected = null;
  if (gatewayId) {
    selected = active.find((g) => String(g._id) === String(gatewayId));
  }
  if (!selected && gatewayType) {
    selected = active.find((g) => g.GatewayType === gatewayType);
  }

  if (!selected) {
    throw createError(400, 'The selected payment method is not available for this academy');
  }
  return selected;
};

const toggleClientGateway = async (adminId, lmsId, gatewayId, isActive) => {
  if (!lmsId) throw createError(400, 'lmsId is required');
  await requirePermission(adminId, lmsId, 'manage_payments');

  const gateway = await ClientPaymentGateway.findOne({ _id: gatewayId, LMS_ID: lmsId });
  if (!gateway) throw createError(404, 'Configured gateway not found');

  // Decision 38: re-validate stored credentials before (re)activating, so a
  // student is never offered a gateway whose credentials no longer work.
  if (isActive) {
    let credentials;
    try {
      credentials = decrypt(gateway.credentials);
    } catch {
      throw createError(400, 'Stored credentials could not be read — re-enter them before activating');
    }
    const isValid = await validateViaFactory(gateway.GatewayType, credentials);
    if (!isValid) {
      throw createError(400, 'Credential validation failed — update the credentials before activating');
    }
  }

  gateway.isActive = !!isActive;
  await gateway.save();

  return { id: gateway._id, isActive: gateway.isActive };
};

module.exports = {
  listAvailableGateways,
  configureGateway,
  getConfiguredGateways,
  getActiveGatewaysForCheckout,
  resolveActiveGateway,
  toggleClientGateway
};
