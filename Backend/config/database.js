const mongoose = require('mongoose');

const DEFAULT_MONGODB_URI = 'mongodb://127.0.0.1:27017/sebayt';

function connectDatabase(uri) {
  const mongoUri = uri || process.env.MONGODB_URI || DEFAULT_MONGODB_URI;

  mongoose.set('strictQuery', true);

  return mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 }).then(() => {
    console.log(`✅ MongoDB connected successfully → ${mongoUri}`);
    return mongoose.connection;
  });
}

module.exports = connectDatabase;
