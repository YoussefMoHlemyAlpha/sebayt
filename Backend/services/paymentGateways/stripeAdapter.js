const BaseAdapter = require('./baseAdapter');
const crypto = require('crypto');

/**
 * Example Stripe payment gateway adapter.
 *
 * Expected credentials shape:
 *   { secret_key: 'sk_test_...' | 'sk_live_...' }
 *
 * NOTE: This is a structural example. Real Stripe integration would use the
 * `stripe` npm package to create PaymentIntents. For now, this adapter
 * validates credential format and simulates a charge when no Stripe SDK is
 * available.
 *
 * TODO: Replace simulation with real Stripe SDK calls once the `stripe`
 * package is added as a dependency.
 */
class StripeAdapter extends BaseAdapter {
  constructor(credentials) {
    super(credentials);
    this.secretKey = credentials && credentials.secret_key;
  }

  async charge(amount, currency, metadata) {
    if (!this.secretKey) {
      throw new Error('Stripe secret_key is not configured');
    }

    // TODO: Replace with real Stripe PaymentIntent creation:
    // const stripe = require('stripe')(this.secretKey);
    // const intent = await stripe.paymentIntents.create({
    //   amount: Math.round(amount * 100), // Stripe uses integer cents
    //   currency: currency.toLowerCase(),
    //   metadata
    // });
    // return { transactionId: intent.id, status: intent.status };

    // Simulated response for structural completeness.
    const transactionId = `pi_${crypto.randomBytes(16).toString('hex')}`;

    return {
      transactionId,
      status: 'success'
    };
  }

  async validateCredentials(credentials) {
    const key = credentials && credentials.secret_key;

    if (!key || typeof key !== 'string') {
      return false;
    }

    // Basic format check: Stripe keys start with sk_test_ or sk_live_.
    return /^sk_(test|live)_[a-zA-Z0-9_]+$/.test(key);
  }
}

module.exports = StripeAdapter;
