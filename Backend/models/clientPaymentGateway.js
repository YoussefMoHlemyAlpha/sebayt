const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;
const Mixed = Schema.Types.Mixed;

const clientPaymentGatewaySchema = new Schema(
  {
    LMS_ID: ObjectId,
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
  findActiveGatewaysByLms,
  upsertClientPaymentGateway
};
