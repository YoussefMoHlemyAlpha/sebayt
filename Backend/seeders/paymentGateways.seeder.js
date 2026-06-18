/**
 * Seeds the system-level PaymentGateway catalog (provider definitions).
 *
 * These are platform-wide records (not per-tenant) and MUST exist before any
 * LMS can configure a gateway, so this is a prerequisite seeder. Idempotent:
 * upserts by `Name`, safe to run repeatedly.
 */

const { PaymentGateway } = require('../models/paymentGateway');

const gateways = [
  {
    Name: 'Stripe',
    Logo: 'https://upload.wikimedia.org/wikipedia/commons/b/ba/Stripe_Logo%2C_revised_2016.svg',
    Required_Fields: [
      { field_name: 'public_key', field_type: 'text' },
      { field_name: 'secret_key', field_type: 'secret' }
    ]
  },
  {
    Name: 'PayPal',
    Logo: 'https://upload.wikimedia.org/wikipedia/commons/b/b5/PayPal.svg',
    Required_Fields: [
      { field_name: 'client_id', field_type: 'text' },
      { field_name: 'client_secret', field_type: 'secret' },
      { field_name: 'environment', field_type: 'select', Options: ['sandbox', 'production'] }
    ]
  },
  {
    Name: 'Paymob',
    Logo: 'https://images.crunchbase.com/image/upload/c_pad,h_256,w_256,f_auto,q_auto:eco,dpr_1/ub9k9eom19ebedxft62s',
    Required_Fields: [
      { field_name: 'api_key', field_type: 'secret' },
      { field_name: 'integration_id', field_type: 'text' },
      { field_name: 'iframe_id', field_type: 'text' },
      { field_name: 'hmac_secret', field_type: 'secret' }
    ]
  }
];

const seedPaymentGateways = async () => {
  for (const gateway of gateways) {
    await PaymentGateway.findOneAndUpdate(
      { Name: gateway.Name },
      { $set: gateway },
      { upsert: true, new: true }
    );
    console.log(`  - upserted gateway: ${gateway.Name}`);
  }

  return gateways.length;
};

module.exports = { seedPaymentGateways, gateways };
