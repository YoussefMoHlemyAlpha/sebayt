const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;
const Mixed = Schema.Types.Mixed;

const clientPaymentGatewaySchema = new Schema(
  {
    LMS_ID: ObjectId,
    // Stable reference to the catalog PaymentGateway (Decision 40 — join by _id,
    // not by the fragile PaymentGateway.Name). GatewayType is kept as a
    // denormalized copy of the catalog Name for adapter selection + display.
    PaymentGateway_ID: ObjectId,
    GatewayType: String,
    isActive: Boolean,
    credentials: Mixed,
  },
  { timestamps: true }
);

clientPaymentGatewaySchema.index({ LMS_ID: 1 });

const ClientPaymentGateway = mongoose.model(
  'ClientPaymentGateway',
  clientPaymentGatewaySchema,
  'client_payment_gateways'
);

const createClientPaymentGateway = async (data) => {
  return ClientPaymentGateway.create(data);
};

const findClientPaymentGatewaysByLms = async (lmsId) => {
  return ClientPaymentGateway.find({ LMS_ID: lmsId });
};

const findClientPaymentGatewayByLmsAndType = async (lmsId, gatewayType) => {
  return ClientPaymentGateway.findOne({ LMS_ID: lmsId, GatewayType: gatewayType });
};

// Resolve a tenant's configured gateway by its own _id (Decision 40 — the
// storefront sends this id at checkout instead of a gateway name string).
const findClientPaymentGatewayById = async (lmsId, id) => {
  return ClientPaymentGateway.findOne({ LMS_ID: lmsId, _id: id });
};

const findActiveGatewaysByLms = async (lmsId) => {
  return ClientPaymentGateway.find({ LMS_ID: lmsId, isActive: true });
};

const upsertClientPaymentGateway = async (lmsId, gatewayType, updates) => {
  return ClientPaymentGateway.findOneAndUpdate(
    { LMS_ID: lmsId, GatewayType: gatewayType },
    { $set: updates },
    { new: true, upsert: true }
  );
};

module.exports = {
  ClientPaymentGateway,
  createClientPaymentGateway,
  findClientPaymentGatewaysByLms,
  findClientPaymentGatewayByLmsAndType,
  findClientPaymentGatewayById,
  findActiveGatewaysByLms,
  upsertClientPaymentGateway
};
