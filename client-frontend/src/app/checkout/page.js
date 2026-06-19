'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import SiteShell from '@/components/SiteShell';
import { useCart } from '@/components/CartProvider';
import { getCheckoutGateways, initiateCheckout } from '@/lib/api';
import { formatPrice } from '@/lib/format';

const ISSUE_LABELS = {
  price_changed: 'Price changed',
  unpublished: 'No longer available',
  deleted: 'Removed',
  now_owned: 'You already own this',
  coupon_invalid: 'Coupon is invalid',
  coupon_expired: 'Coupon expired',
  minimum_not_met: 'Coupon minimum not met'
};

function Checkout({ tenant, token }) {
  const router = useRouter();
  const { cart, refresh } = useCart();
  const [coupon, setCoupon] = useState('');
  const [gateways, setGateways] = useState([]);
  const [gatewayId, setGatewayId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [diff, setDiff] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setCoupon(params.get('coupon') || '');
  }, []);

  useEffect(() => {
    let active = true;
    getCheckoutGateways(tenant)
      .then((d) => {
        if (!active) return;
        setGateways(d.gateways || []);
        if (d.gateways && d.gateways[0]) setGatewayId(d.gateways[0].id);
      })
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [tenant]);

  const items = cart.items || [];
  const currency = (items[0] && items[0].plan.currency) || 'USD';
  const subtotal = cart.subtotal || 0;

  const pay = async () => {
    setError('');
    setDiff(null);
    if (!gatewayId) {
      setError('No payment method is available for this academy.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        items: items.map((i) => ({ monetizationPlanId: i.monetizationPlanId, price: i.price })),
        gatewayId,
        couponName: coupon.trim() || null
      };
      const result = await initiateCheckout(tenant, token, payload);
      await refresh();
      router.push(`/checkout/success?tx=${encodeURIComponent(result.gatewayTransactionId)}`);
    } catch (e) {
      if (e.diff) {
        setDiff(e.diff);
        await refresh();
      } else {
        setError(e.message);
      }
      setBusy(false);
    }
  };

  if (items.length === 0 && !busy) {
    return (
      <main className="site-cart">
        <div className="site-cart-empty">
          <h1>Nothing to check out</h1>
          <Link href="/courses" className="site-button site-button-primary">Browse courses</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="site-cart">
      <h1>Checkout</h1>

      {diff ? (
        <div className="site-diff-banner site-diff-block" role="alert">
          <strong>Your cart changed — please review before paying.</strong>
          <ul>
            {diff.items.filter((i) => !i.ok).map((i) => (
              <li key={i.monetizationPlanId}>
                {i.issues.map((iss) => ISSUE_LABELS[iss] || iss).join(', ')}
              </li>
            ))}
            {diff.coupon && !diff.coupon.ok ? <li>{ISSUE_LABELS[diff.coupon.issue] || 'Coupon issue'}</li> : null}
          </ul>
          <Link href="/cart" className="site-button site-button-secondary">Review cart</Link>
        </div>
      ) : null}

      <div className="site-cart-layout">
        <div className="site-cart-items">
          {items.map((item) => (
            <div key={item.monetizationPlanId} className="site-cart-row">
              <div className="site-cart-row-main">
                <strong>{item.assetName}</strong>
                <span>{item.plan.name || item.plan.accessLabel}</span>
              </div>
              <span className="site-price">{item.price <= 0 ? 'Free' : formatPrice(item.price, currency)}</span>
            </div>
          ))}

          <div className="site-gateway-select">
            <h2>Payment method</h2>
            {gateways.length === 0 ? (
              <p className="site-buybox-note">No payment method is configured for this academy.</p>
            ) : (
              gateways.map((g) => (
                <label key={g.id} className={`site-plan-option ${g.id === gatewayId ? 'is-selected' : ''}`}>
                  <input
                    type="radio"
                    name="gateway"
                    checked={g.id === gatewayId}
                    onChange={() => setGatewayId(g.id)}
                  />
                  <span className="site-plan-option-main site-gateway-option-main">
                    {g.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="site-gateway-logo" src={g.logo} alt="" />
                    ) : null}
                    <strong>{g.name || g.gatewayType}</strong>
                  </span>
                </label>
              ))
            )}
          </div>
        </div>

        <aside className="site-checkout-summary">
          <h2>Order summary</h2>
          {coupon ? <p className="site-coupon-ok">Coupon: {coupon}</p> : null}
          <dl className="site-summary-lines">
            <div className="site-summary-total"><dt>Total</dt><dd>{formatPrice(subtotal, currency)}</dd></div>
          </dl>
          <p className="site-buybox-note">Coupon discounts are re-applied securely at payment.</p>
          {error ? <p className="site-buybox-error" role="alert">{error}</p> : null}
          <button
            type="button"
            className="site-button site-button-primary"
            disabled={busy || gateways.length === 0 || items.length === 0}
            onClick={pay}
          >
            {busy ? 'Processing…' : 'Pay now'}
          </button>
        </aside>
      </div>
    </main>
  );
}

export default function CheckoutPage() {
  return <SiteShell requireAuth>{(ctx) => <Checkout {...ctx} />}</SiteShell>;
}
