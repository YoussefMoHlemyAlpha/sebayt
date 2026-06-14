const mongoose = require('mongoose');
const { PaymentGateway } = require('./models/paymentGateway');

const seedData = [
  {
    Name: 'Stripe',
    Logo: 'https://upload.wikimedia.org/wikipedia/commons/b/ba/Stripe_Logo%2C_revised_2016.svg',
    Required_Fields: [
      { field_name: 'secret_key', field_type: 'secret' }
    ]
  }
];

mongoose.connect('mongodb://127.0.0.1:27017/sebayt')
  .then(async () => {
    console.log('Connected to MongoDB.');
    
    for (const gateway of seedData) {
      await PaymentGateway.findOneAndUpdate(
        { Name: gateway.Name },
        { $set: gateway },
        { upsert: true, new: true }
      );
    }
    
    console.log('✅ Payment Gateways seeded successfully!');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Error connecting to MongoDB:', err);
    process.exit(1);
  });
