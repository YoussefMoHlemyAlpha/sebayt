require('dotenv').config();
const mongoose = require('mongoose');
const { PaymentGateway } = require('./models/paymentGateway');

const seedData = [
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

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sebayt';

mongoose.connect(MONGO_URI)
  .then(async () => {
    console.log(`Connected to MongoDB at ${MONGO_URI}.`);
    
    for (const gateway of seedData) {
      await PaymentGateway.findOneAndUpdate(
        { Name: gateway.Name },
        { $set: gateway },
        { upsert: true, new: true }
      );
      console.log(`- Upserted ${gateway.Name}`);
    }
    
    console.log('✅ Payment Gateways seeded successfully!');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Error connecting to MongoDB:', err);
    process.exit(1);
  });
