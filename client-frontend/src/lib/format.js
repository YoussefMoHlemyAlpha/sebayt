/**
 * Storefront formatting helpers.
 */

// Format a numeric amount with the tenant currency. Falls back gracefully when
// the currency code is unknown.
export const formatPrice = (amount, currency = 'USD') => {
  const value = Number(amount || 0);
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
};

// Pending intent stashed before an auth detour (Decision 2) — resumed after login.
export const PENDING_BUY_KEY = 'sebayt_pending_buy';
