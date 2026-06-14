const BaseAdapter = require('./baseAdapter');
const crypto = require('crypto');

/**
 * Mock / sandbox payment gateway adapter.
 * Used when PAYMENT_SANDBOX_MODE=true (global flag).
 * Always succeeds — returns a generated mock_txn_* ID.
 */
class MockAdapter extends BaseAdapter {
  constructor(credentials) {
    super(credentials);
  }

  async charge(amount, currency, metadata) {
    // Simulate a short processing delay.
    await new Promise((resolve) => setTimeout(resolve, 100));

    const transactionId = `mock_txn_${crypto.randomBytes(12).toString('hex')}`;

    return {
      transactionId,
      status: 'success'
    };
  }

  async validateCredentials(credentials) {
    // In sandbox mode, any non-empty credentials object passes validation.
    return Boolean(credentials && typeof credentials === 'object' && Object.keys(credentials).length > 0);
  }
}

module.exports = MockAdapter;
