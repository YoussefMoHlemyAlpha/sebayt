/**
 * Base payment gateway adapter interface.
 *
 * Every concrete adapter must implement:
 * - charge(amount, currency, metadata) → { transactionId, status }
 * - validateCredentials(credentials) → boolean
 *
 * TODO: Payment gateway webhooks for async status updates (subscription
 * renewals, delayed confirmations) are out of scope. The adapter interface
 * is designed so that a receiveWebhook(payload) method can be added later
 * without breaking existing adapters.
 */

class BaseAdapter {
  constructor(credentials) {
    this.credentials = credentials;
  }

  /**
   * Charge the customer.
   * @param {number} amount - Total amount in tenant currency (decimal).
   * @param {string} currency - ISO 4217 currency code (e.g. 'USD').
   * @param {object} metadata - { studentId, lmsId, itemCount, ... }
   * @returns {Promise<{ transactionId: string, status: string }>}
   */
  async charge(amount, currency, metadata) {
    throw new Error('charge() must be implemented by concrete adapter');
  }

  /**
   * Validate that the provided credentials are correct / usable.
   * May make a real test API call (e.g. Stripe balance check) or simply
   * verify required fields are present and correctly formatted.
   * @param {object} credentials - Decrypted credential object.
   * @returns {Promise<boolean>}
   */
  async validateCredentials(credentials) {
    throw new Error('validateCredentials() must be implemented by concrete adapter');
  }
}

module.exports = BaseAdapter;
