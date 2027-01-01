// Each test file gets its own database, so files can run in parallel.
require('../src/config/env');

const { connectDB, mongoose } = require('../src/config/database');

beforeAll(async () => {
  if (mongoose.connection.readyState === 0) {
    const base = process.env.MONGODB_URI.replace(/\/[^/]*$/, '');
    process.env.MONGODB_URI = `${base}/eco-intellect-test-${process.env.JEST_WORKER_ID || 1}`;
    // Build the indexes once, on an empty database, instead of racing autoIndex.
    mongoose.set('autoIndex', false);
    await connectDB();
    await mongoose.connection.dropDatabase();
    await Promise.all(Object.values(mongoose.models).map(m => m.createIndexes()));
  }
}, 30000);

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});
