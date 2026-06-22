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

export default function BuyBox({
  commerceEnabled,
  currency,
  plans = [],
  accessOptions,
  eligibility,
  assetType,
  courseId,
  variant = 'default'
}) {
  const { requestBuy } = useCart();
  const optionGroups = accessOptions?.length
    ? accessOptions.filter((group) => group.plans?.length)
    : [{ type: assetType, name: 'Course access', plans }];
  const allPlans = optionGroups.flatMap((group) =>
    group.plans.map((plan) => ({ ...plan, scopeType: group.type, scopeName: group.name }))
  );
  const [selectedId, setSelectedId] = useState(allPlans[0] ? allPlans[0].id : null);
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
  const goToCourseHref = assetType === 'Course' && courseId ? `/courses/${courseId}` : '/learn';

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

  if (allPlans.length === 0) {
    return (
      <div className="site-buybox">
        <p className="site-buybox-note">Not available right now.</p>
      </div>
    );
  }

  const selected = allPlans.find((p) => p.id === selectedId) || allPlans[0];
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
    <div className={`site-buybox ${variant === 'course-reference' ? 'site-buybox-reference' : ''}`}>
      {isRenew ? <span className="site-buybox-note">Your access expired — renew to continue</span> : null}

      <div className="site-buybox-intro">
        <span className="site-buybox-kicker">{isRenew ? 'Restore access' : 'Choose how to enroll'}</span>
        <strong>
          {selected.isFree ? 'Free' : formatPrice(selected.price, currency)}
        </strong>
        <p>{selected.scopeName} · {selected.accessLabel}</p>
      </div>

      {variant === 'course-reference' ? (
        <div className="site-reference-plan-list" role="radiogroup" aria-label="Choose an access plan">
          {allPlans.map((plan, index) => (
            <label
              key={plan.id}
              className={`site-reference-plan ${plan.id === selected.id ? 'is-selected' : ''}`}
            >
              <input
                type="radio"
                name="plan"
                checked={plan.id === selected.id}
                onChange={() => setSelectedId(plan.id)}
              />
              <span className="site-reference-plan-copy">
                <span>
                  <small>{plan.scopeType} plan</small>
                  {index === 0 ? <em>Best value</em> : null}
                </span>
                <strong>{plan.name || plan.scopeName}</strong>
                <p>{plan.scopeName} · {plan.accessLabel}</p>
              </span>
              <b>{plan.isFree ? 'Free' : formatPrice(plan.price, currency)}</b>
            </label>
          ))}
        </div>
      ) : allPlans.length > 1 || optionGroups.length > 1 ? (
        <div className="site-plan-groups" role="radiogroup" aria-label="Choose an access plan">
          {optionGroups.map((group) => (
            <section key={`${group.type}:${group.id || 'platform'}`} className="site-plan-group">
              <div className="site-plan-group-heading">
                <span>{group.type}</span>
                <strong>{group.name}</strong>
                {group.description ? <p>{group.description}</p> : null}
              </div>
              <div className="site-plan-selector">
                {group.plans.map((plan) => (
                  <label
                    key={plan.id}
                    className={`site-plan-option ${plan.id === selected.id ? 'is-selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="plan"
                      checked={plan.id === selected.id}
                      onChange={() => setSelectedId(plan.id)}
                    />
                    <span className="site-plan-option-main">
                      <span>{plan.name || plan.accessLabel}</span>
                      <small>
                        {plan.accessLabel}
                        {plan.monetizationType
                          ? ` · ${plan.monetizationType === 'ONE_TIME' ? 'One-time purchase' : plan.monetizationType}`
                          : ''}
                      </small>
                    </span>
                    <strong>{plan.isFree ? 'Free' : formatPrice(plan.price, currency)}</strong>
                  </label>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : null}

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

      <div className="site-buybox-assurance" aria-label="Access information">
        <span>Access starts after enrollment</span>
        {!selected.isFree ? <span>Final total confirmed before payment</span> : null}
      </div>
    </div>
  );
}
