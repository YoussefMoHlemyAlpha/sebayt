'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import SiteShell from '@/components/SiteShell';
import { useCart } from '@/components/CartProvider';
import { getCheckoutGateways, initiateCheckout, validateCart } from '@/lib/api';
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

function Checkout({ tenant, token, initialCoupon = '' }) {
  const router = useRouter();
  const { cart, refresh } = useCart();
  const [couponInput, setCouponInput] = useState(initialCoupon);
  const [coupon, setCoupon] = useState(initialCoupon.trim());
  const [gateways, setGateways] = useState([]);
  const [gatewayId, setGatewayId] = useState('');
  const [busy, setBusy] = useState(false);
  const [validating, setValidating] = useState(true);
  const [error, setError] = useState('');
  const [diff, setDiff] = useState(null);
  const [quote, setQuote] = useState(null);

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
  const cartSignature = items
    .map((item) => `${item.monetizationPlanId}:${item.price}`)
    .join('|');
  const currency = quote?.currency || (items[0] && items[0].plan.currency) || 'USD';

  const validateOrder = useCallback(async () => {
    if (!items.length) {
      setQuote(null);
      setDiff(null);
      setValidating(false);
      return;
    }

    setValidating(true);
    setError('');
    try {
      const result = await validateCart(tenant, token, coupon.trim() || null);
      setQuote(result);
      setDiff(result.clean ? null : result);
    } catch (validationError) {
      setQuote(null);
      setError(validationError.message || 'Could not confirm your order total.');
    } finally {
      setValidating(false);
    }
  }, [coupon, items.length, tenant, token]);

  const applyCoupon = (event) => {
    event.preventDefault();
    const nextCoupon = couponInput.trim();
    if (nextCoupon === coupon) {
      validateOrder();
      return;
    }
    setCoupon(nextCoupon);
  };

  const removeCoupon = () => {
    setCouponInput('');
    setCoupon('');
  };

  useEffect(() => {
    const timer = window.setTimeout(() => validateOrder(cartSignature), 0);
    return () => window.clearTimeout(timer);
  }, [cartSignature, validateOrder]);

  const pay = async () => {
    setError('');
    setDiff(null);
    if (!quote?.clean) {
      setError('Please review the latest order details before continuing.');
      await validateOrder();
      return;
    }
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
        setQuote(e.diff);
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

  const subtotal = quote?.subtotal ?? cart.subtotal ?? 0;
  const discount = quote?.coupon?.ok ? quote.coupon.totalDiscount || 0 : 0;
  const total = quote?.total ?? subtotal;
  const paymentLabel = total <= 0 ? 'Complete order' : `Pay ${formatPrice(total, currency)}`;

  return (
    <main className="site-cart">
      <h1>Checkout</h1>

      {diff ? (
        <div className="site-diff-banner site-diff-block" role="alert">
          <strong>Your cart changed — please review before paying.</strong>
          <ul>
            {(diff.items || []).filter((i) => !i.ok).map((i) => (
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
          <form className="site-coupon" onSubmit={applyCoupon}>
            <input
              className="site-input"
              value={couponInput}
              onChange={(event) => setCouponInput(event.target.value)}
              placeholder="Coupon code"
              aria-label="Coupon code"
            />
            <button
              type="submit"
              className="site-button site-button-secondary"
              disabled={validating || !couponInput.trim()}
            >
              Apply
            </button>
          </form>
          {validating ? <p className="site-buybox-note" role="status">Confirming your total…</p> : null}
          {coupon && quote?.coupon?.ok ? (
            <div className="site-coupon-status">
              <p className="site-coupon-ok">Coupon applied: {quote.coupon.couponName || coupon}</p>
              <button type="button" className="site-link-button" onClick={removeCoupon}>
                Remove
              </button>
            </div>
          ) : null}
          <dl className="site-summary-lines">
            <div><dt>Subtotal</dt><dd>{formatPrice(subtotal, currency)}</dd></div>
            {discount > 0 ? (
              <div><dt>Discount</dt><dd>−{formatPrice(discount, currency)}</dd></div>
            ) : null}
            <div className="site-summary-total">
              <dt>Total due</dt>
              <dd>{formatPrice(total, currency)}</dd>
            </div>
          </dl>
          <p className="site-buybox-note">
            This total is confirmed securely again before your payment is submitted.
          </p>
          {error ? <p className="site-buybox-error" role="alert">{error}</p> : null}
          <button
            type="button"
            className="site-button site-button-primary"
            disabled={
              busy ||
              validating ||
              !quote?.clean ||
              gateways.length === 0 ||
              items.length === 0
            }
            onClick={pay}
          >
            {busy ? 'Processing…' : paymentLabel}
          </button>
        </aside>
      </div>
    </main>
  );
}

export default function CheckoutPage({ searchParams }) {
  const params = use(searchParams);
  const initialCoupon = String(params?.coupon || '');
  return (
    <SiteShell requireAuth>
      {(ctx) => <Checkout {...ctx} initialCoupon={initialCoupon} />}
    </SiteShell>
  );
}
