const assert = require('assert');
const supertest = require('supertest');
const app = require('../app');

const request = supertest(app);

const run = async () => {
  console.log('\n🧪 Request Size Tests\n');

  const normalImagePayload = {
    image: `data:image/png;base64,${'a'.repeat(1024 * 1024)}`
  };
  const accepted = await request.post('/api/route-that-does-not-exist').send(normalImagePayload);

  assert.strictEqual(accepted.status, 404);
  assert.notStrictEqual(accepted.body.message, 'request entity too large');
  console.log('  ✓ JSON image payloads above Express’s old 100 KB default are accepted');

  console.log('\n✅ Request size tests passed!\n');
};

run().catch((error) => {
  console.error('\n❌ Request size test failed:', error.message);
  console.error(error);
  process.exit(1);
});
