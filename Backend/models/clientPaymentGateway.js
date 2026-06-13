const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const clientPaymentGatewaySchema = new Schema(
  {
    LMS_ID: ObjectId,
    GatewayType: String,
    isActive: Boolean
  },
  { timestamps: true }
);

module.exports = mongoose.model(
  'ClientPaymentGateway',
  clientPaymentGatewaySchema,
  'client_payment_gateways'
);
