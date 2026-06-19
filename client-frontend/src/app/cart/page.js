'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import SiteShell from '@/components/SiteShell';
import { useCart } from '@/components/CartProvider';
import { applyCoupon } from '@/lib/api';
import { formatPrice } from '@/lib/format';

function CartView({ tenant }) {
  const router = useRouter();
  const { cart, removeItem } = useCart();
  const [couponName, setCouponName] = useState('');
  const [couponResult, setCouponResult] = useState(null);
  const [couponError, setCouponError] = useState('');
  const [busy, setBusy] = useState(false);

  const currency = (cart.items[0] && cart.items[0].plan.currency) || 'USD';
  const items = cart.items || [];

  const checkCoupon = async () => {
    setCouponError('');
    setCouponResult(null);
    if (!couponName.trim()) return;
    try {
      const res = await applyCoupon(
        tenant,
        couponName.trim(),
        items.map((i) => ({ monetizationPlanId: i.monetizationPlanId, price: i.price }))
      );
      setCouponResult(res);
    } catch (e) {
      setCouponError(e.message);
    }
  };

  const remove = async (planId) => {
    setBusy(true);
    setCouponResult(null);
    try {
      await removeItem(planId);
    } finally {
      setBusy(false);
    }
  };

  const goCheckout = () => {
    const params = couponResult ? `?coupon=${encodeURIComponent(couponName.trim())}` : '';
    router.push(`/checkout${params}`);
  };

  if (items.length === 0) {
    return (
      <main className="site-cart">
        <div className="site-cart-empty">
          <h1>Your cart is empty</h1>
          <p>Browse the catalog to find your next course.</p>
          <Link href="/courses" className="site-button site-button-primary">Browse courses</Link>
        </div>
      </main>
    );
  }

  const subtotal = cart.subtotal || 0;
  const discount = couponResult ? couponResult.totalDiscount : 0;
  const total = couponResult ? couponResult.newTotal : subtotal;

  return (
    <main className="site-cart">
      <h1>Your cart</h1>
      <div className="site-cart-layout">
        <div className="site-cart-items">
          {items.map((item) => {
            const owned = item.eligibility && (item.eligibility.state === 'active' || item.eligibility.state === 'covered');
            return (
              <div key={item.monetizationPlanId} className="site-cart-row">
                <div className="site-cart-row-main">
                  <strong>{item.assetName}</strong>
                  <span>{item.plan.name || item.plan.accessLabel}</span>
                  {owned ? <span className="site-diff-banner">You already own this — remove it</span> : null}
                </div>
                <div className="site-cart-row-side">
                  <span className="site-price">{item.price <= 0 ? 'Free' : formatPrice(item.price, currency)}</span>
                  <button type="button" className="site-link-button" disabled={busy} onClick={() => remove(item.monetizationPlanId)}>
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <aside className="site-checkout-summary">
          <h2>Summary</h2>
          <div className="site-coupon">
            <input
              className="site-input"
              placeholder="Coupon code"
              value={couponName}
              onChange={(e) => setCouponName(e.target.value)}
            />
            <button type="button" className="site-button site-button-secondary" onClick={checkCoupon}>Apply</button>
          </div>
          {couponError ? <p className="site-buybox-error">{couponError}</p> : null}
          {couponResult ? <p className="site-coupon-ok">Coupon applied — −{formatPrice(discount, currency)}</p> : null}

          <dl className="site-summary-lines">
            <div><dt>Subtotal</dt><dd>{formatPrice(subtotal, currency)}</dd></div>
            {discount > 0 ? <div><dt>Discount</dt><dd>−{formatPrice(discount, currency)}</dd></div> : null}
            <div className="site-summary-total"><dt>Total</dt><dd>{formatPrice(total, currency)}</dd></div>
          </dl>

          <button type="button" className="site-button site-button-primary" onClick={goCheckout}>
            Proceed to checkout
          </button>
        </aside>
      </div>
    </main>
  );
}

export default function CartPage() {
  return <SiteShell requireAuth>{(ctx) => <CartView {...ctx} />}</SiteShell>;
}
