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

const PaymentGateway = mongoose.model('PaymentGateway', paymentGatewaySchema, 'payment_gateways');

const findAllPaymentGateways = async () => {
  return PaymentGateway.find({});
};

const findPaymentGatewayByName = async (name) => {
  return PaymentGateway.findOne({ Name: name });
};

const findPaymentGatewayById = async (id) => {
  return PaymentGateway.findById(id);
};

module.exports = {
  PaymentGateway,
  findAllPaymentGateways,
  findPaymentGatewayByName,
  findPaymentGatewayById
};
