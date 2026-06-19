/**
 * Per-tenant commerce capability flag (Feature 1, Decision 1).
 *
 * Stored at lmsConfiguration.Meta_Data.commerce.enabled. A MISSING flag is
 * treated as enabled (true) so existing tenants keep selling; an admin can
 * explicitly switch a tenant to private (commerce off) from the dashboard.
 */
const isCommerceEnabled = (lms) => {
  const commerce = lms && lms.Meta_Data && lms.Meta_Data.commerce;
  if (!commerce || typeof commerce.enabled === 'undefined') {
    return true;
  }
  return Boolean(commerce.enabled);
};

module.exports = { isCommerceEnabled };
