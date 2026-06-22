'use client';

/**
 * Header cart icon + item count (Decision 3). Hidden when the tenant has commerce
 * disabled (Decision 1) or the visitor is not signed in. Clicking it opens the
 * slide-out cart sidebar (CartDrawer) rather than navigating to a page.
 */

import { useCart } from '@/components/CartProvider';

export default function MiniCart({ commerceEnabled = true }) {
  const { count, authed, openCart } = useCart();

  if (!commerceEnabled || !authed) {
    return null;
  }

  return (
    <button
      type="button"
      className="site-minicart"
      onClick={openCart}
      aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}
    >
      <span className="site-minicart-icon" aria-hidden="true">🛒</span>
      {count > 0 ? <span className="site-cart-count">{count}</span> : null}
    </button>
  );
}
