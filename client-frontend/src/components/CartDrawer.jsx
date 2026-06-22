'use client';

/**
 * Slide-out cart sidebar (Decision 3). Opened from the header cart icon
 * (MiniCart) or after an "Add to cart" action. Lists the server-persisted cart
 * items, lets the student remove items, and routes to the checkout page on
 * "Proceed to checkout". Fully theme-driven via the --site-* tokens.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCart } from '@/components/CartProvider';
import { formatPrice } from '@/lib/format';

export default function CartDrawer() {
  const router = useRouter();
  const { cart, authed, drawerOpen, closeCart, removeItem } = useCart();
  const [busyId, setBusyId] = useState(null);

  // Close on Escape while open.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') closeCart();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen, closeCart]);

  // Lock body scroll while the drawer is open.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [drawerOpen]);

  if (!authed) {
    return null;
  }

  const items = cart.items || [];
  const currency = (items[0] && items[0].plan.currency) || 'USD';
  const subtotal = cart.subtotal || 0;

  const remove = async (planId) => {
    setBusyId(planId);
    try {
      await removeItem(planId);
    } finally {
      setBusyId(null);
    }
  };

  const goCheckout = () => {
    closeCart();
    router.push('/checkout');
  };

  return (
    <div
      className={drawerOpen ? 'site-cart-drawer-root is-open' : 'site-cart-drawer-root'}
      aria-hidden={drawerOpen ? undefined : true}
    >
      <button
        type="button"
        className="site-cart-drawer-overlay"
        aria-label="Close cart"
        tabIndex={drawerOpen ? 0 : -1}
        onClick={closeCart}
      />

      <aside
        className="site-cart-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
      >
        <header className="site-cart-drawer-head">
          <strong>Your cart{items.length ? ` (${items.length})` : ''}</strong>
          <button
            type="button"
            className="site-cart-drawer-close"
            aria-label="Close cart"
            onClick={closeCart}
          >
            ✕
          </button>
        </header>

        {items.length === 0 ? (
          <div className="site-cart-drawer-empty">
            <p>Your cart is empty.</p>
            <Link href="/courses" className="site-button site-button-secondary" onClick={closeCart}>
              Browse courses
            </Link>
          </div>
        ) : (
          <>
            <div className="site-cart-drawer-items">
              {items.map((item) => {
                const owned =
                  item.eligibility &&
                  (item.eligibility.state === 'active' || item.eligibility.state === 'covered');
                return (
                  <div key={item.monetizationPlanId} className="site-cart-drawer-row">
                    <div className="site-cart-drawer-row-main">
                      <strong>{item.assetName}</strong>
                      <span>{item.plan.name || item.plan.accessLabel}</span>
                      {owned ? (
                        <span className="site-diff-banner">You already own this — remove it</span>
                      ) : null}
                    </div>
                    <div className="site-cart-drawer-row-side">
                      <span className="site-price">
                        {item.price <= 0 ? 'Free' : formatPrice(item.price, currency)}
                      </span>
                      <button
                        type="button"
                        className="site-link-button"
                        disabled={busyId === item.monetizationPlanId}
                        onClick={() => remove(item.monetizationPlanId)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <footer className="site-cart-drawer-foot">
              <div className="site-cart-drawer-subtotal">
                <span>Subtotal</span>
                <strong>{formatPrice(subtotal, currency)}</strong>
              </div>
              <button
                type="button"
                className="site-button site-button-primary site-cart-drawer-checkout"
                onClick={goCheckout}
              >
                Proceed to checkout
              </button>
              <Link
                href="/cart"
                className="site-cart-drawer-viewcart"
                onClick={closeCart}
              >
                View full cart
              </Link>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
