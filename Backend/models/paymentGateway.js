const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const Mixed = Schema.Types.Mixed;

const requiredFieldSchema = new Schema(
  {
    field_name: String,
    field_type: String,
    Options: [Mixed],
    validation: Mixed
  },
  { _id: false }
);

const paymentGatewaySchema = new Schema(
  {
    Name: String,
    Logo: String,
    Required_Fields: [requiredFieldSchema]
  },
  { timestamps: true }
);

module.exports = mongoose.model('PaymentGateway', paymentGatewaySchema, 'payment_gateways');
