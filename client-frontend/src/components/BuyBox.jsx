'use client';

/**
 * State-aware buy box (Feature 1, Decision 5). Resolves the student's access
 * state for an asset and renders the right action — never offering to pay again
 * for content already actively owned:
 *
 *   active   → Go to course (buy hidden)
 *   covered  → Included in your plan → Go to course
 *   expired  → Renew (price + buy)
 *   in_cart  → In cart / View cart
 *   none     → plan selector + Add to cart + Buy now  (or Enroll for free if $0)
 *
 * A guest who clicks any buy action is routed through login and resumed
 * afterwards (Decision 2) — handled by CartProvider.requestBuy.
 */

import { useState } from 'react';
import Link from 'next/link';
import { useCart } from '@/components/CartProvider';
import { formatPrice } from '@/lib/format';

export default function BuyBox({ commerceEnabled, currency, plans = [], eligibility, assetType, courseId }) {
  const { requestBuy } = useCart();
  const [selectedId, setSelectedId] = useState(plans[0] ? plans[0].id : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!commerceEnabled) {
    return (
      <div className="site-buybox">
        <p className="site-buybox-note">This content isn’t available for purchase.</p>
      </div>
    );
  }

  const state = eligibility ? eligibility.state : 'none';
  const goToCourseHref = assetType === 'Course' && courseId ? `/learn/${courseId}` : '/learn';

  if (state === 'active') {
    return (
      <div className="site-buybox">
        <span className="site-buybox-owned">You have access</span>
        <Link href={goToCourseHref} className="site-button site-button-primary">Go to course</Link>
      </div>
    );
  }

  if (state === 'covered') {
    const via = eligibility && eligibility.via ? eligibility.via : 'your plan';
    return (
      <div className="site-buybox">
        <span className="site-buybox-owned">Included via {via}</span>
        <Link href={goToCourseHref} className="site-button site-button-primary">Go to course</Link>
      </div>
    );
  }

  if (state === 'in_cart') {
    return (
      <div className="site-buybox">
        <span className="site-buybox-note">Already in your cart</span>
        <Link href="/cart" className="site-button site-button-primary">View cart</Link>
      </div>
    );
  }

  if (plans.length === 0) {
    return (
      <div className="site-buybox">
        <p className="site-buybox-note">Not available right now.</p>
      </div>
    );
  }

  const selected = plans.find((p) => p.id === selectedId) || plans[0];
  const isRenew = state === 'expired';

  const act = async (action) => {
    setError('');
    setBusy(true);
    try {
      await requestBuy(action, selected.id);
    } catch (err) {
      setError(err.message || 'Something went wrong');
      setBusy(false);
    }
  };

  return (
    <div className="site-buybox">
      {isRenew ? <span className="site-buybox-note">Your access expired — renew to continue</span> : null}

      {plans.length > 1 ? (
        <div className="site-plan-selector" role="radiogroup" aria-label="Choose a plan">
          {plans.map((plan) => (
            <label key={plan.id} className={`site-plan-option ${plan.id === selected.id ? 'is-selected' : ''}`}>
              <input
                type="radio"
                name="plan"
                checked={plan.id === selected.id}
                onChange={() => setSelectedId(plan.id)}
              />
              <span className="site-plan-option-main">
                <strong>{plan.isFree ? 'Free' : formatPrice(plan.price, currency)}</strong>
                <span>{plan.name || plan.accessLabel}</span>
              </span>
            </label>
          ))}
        </div>
      ) : (
        <div className="site-buybox-price">
          <strong>{selected.isFree ? 'Free' : formatPrice(selected.price, currency)}</strong>
          <span>{selected.name || selected.accessLabel}</span>
        </div>
      )}

      {error ? <p className="site-buybox-error" role="alert">{error}</p> : null}

      <div className="site-buybox-actions">
        {selected.isFree ? (
          <button
            type="button"
            className="site-button site-button-primary"
            disabled={busy}
            onClick={() => act('free')}
          >
            {busy ? 'Enrolling…' : 'Enroll for free'}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="site-button site-button-primary"
              disabled={busy}
              onClick={() => act('buynow')}
            >
              {busy ? 'Working…' : isRenew ? 'Renew now' : 'Buy now'}
            </button>
            <button
              type="button"
              className="site-button site-button-secondary"
              disabled={busy}
              onClick={() => act('add')}
            >
              Add to cart
            </button>
          </>
        )}
      </div>
    </div>
  );
}
