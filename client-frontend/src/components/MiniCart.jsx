'use client';

/**
 * Header cart icon + item count (Decision 3). Hidden when the tenant has commerce
 * disabled (Decision 1) or the visitor is not signed in.
 */

import Link from 'next/link';
import { useCart } from '@/components/CartProvider';

export default function MiniCart({ commerceEnabled = true }) {
  const { count, authed } = useCart();

  if (!commerceEnabled || !authed) {
    return null;
  }

  return (
    <Link href="/cart" className="site-minicart" aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}>
      <span className="site-minicart-icon" aria-hidden="true">🛒</span>
      {count > 0 ? <span className="site-cart-count">{count}</span> : null}
    </Link>
  );
}
