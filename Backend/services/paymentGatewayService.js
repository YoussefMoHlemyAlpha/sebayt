const createError = require('http-errors');
const { requirePermission } = require('./accessService');
const {
  findAllPaymentGateways,
  findPaymentGatewayByName
} = require('../models/paymentGateway');
const {
  findClientPaymentGatewaysByLms,
  upsertClientPaymentGateway,
  findActiveGatewaysByLms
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
  const { findClientPaymentGatewayByLmsAndType } = require('../models/clientPaymentGateway');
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
  const clientGateway = await upsertClientPaymentGateway(lmsId, gatewayType, {
    LMS_ID: lmsId,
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
 */
const getActiveGatewaysForCheckout = async (lmsId) => {
  const clientGateways = await findActiveGatewaysByLms(lmsId);
  const seedGateways = await findAllPaymentGateways();
  const seedMap = new Map(seedGateways.map((g) => [g.Name, g]));

  return clientGateways.map((g) => {
    const seed = seedMap.get(g.GatewayType);
    return {
      gatewayType: g.GatewayType,
      name: seed ? seed.Name : g.GatewayType,
      logo: seed ? seed.Logo : null
    };
  });
};

const createSystemGateway = async (data) => {
  const { Name, Logo, Required_Fields } = data || {};
  if (!Name) {
    throw createError(400, 'Gateway Name is required');
  }
  
  const existing = await findPaymentGatewayByName(Name);
  if (existing) {
    throw createError(400, `Gateway "${Name}" already exists`);
  }

  const PaymentGateway = require('../models/paymentGateway').PaymentGateway;
  const newGateway = await PaymentGateway.create({
    Name,
    Logo: Logo || null,
    Required_Fields: Required_Fields || []
  });

  return newGateway;
};

const deleteSystemGateway = async (gatewayId) => {
  const PaymentGateway = require('../models/paymentGateway').PaymentGateway;
  const gateway = await PaymentGateway.findByIdAndDelete(gatewayId);
  if (!gateway) {
    throw createError(404, 'Gateway not found');
  }
  return { success: true };
};

const updateSystemGateway = async (gatewayId, data) => {
  const { Name, Logo, Required_Fields } = data || {};
  if (!Name) {
    throw createError(400, 'Gateway Name is required');
  }
  
  const PaymentGateway = require('../models/paymentGateway').PaymentGateway;
  
  // Check if name is taken by another gateway
  const existing = await PaymentGateway.findOne({ Name, _id: { $ne: gatewayId } });
  if (existing) {
    throw createError(400, `Gateway "${Name}" already exists`);
  }

  const updatedGateway = await PaymentGateway.findByIdAndUpdate(
    gatewayId,
    { Name, Logo: Logo || null, Required_Fields: Required_Fields || [] },
    { new: true }
  );

  if (!updatedGateway) {
    throw createError(404, 'Gateway not found');
  }

  return updatedGateway;
};

const toggleClientGateway = async (adminId, lmsId, gatewayId, isActive) => {
  if (!lmsId) throw createError(400, 'lmsId is required');
  await requirePermission(adminId, lmsId, 'manage_payments');

  const { ClientPaymentGateway } = require('../models/clientPaymentGateway');
  const gateway = await ClientPaymentGateway.findOneAndUpdate(
    { _id: gatewayId, LMS_ID: lmsId },
    { isActive: !!isActive },
    { new: true }
  );

  if (!gateway) throw createError(404, 'Configured gateway not found');
  return { id: gateway._id, isActive: gateway.isActive };
};

module.exports = {
  listAvailableGateways,
  configureGateway,
  getConfiguredGateways,
  getActiveGatewaysForCheckout,
  createSystemGateway,
  deleteSystemGateway,
  updateSystemGateway,
  toggleClientGateway
};
