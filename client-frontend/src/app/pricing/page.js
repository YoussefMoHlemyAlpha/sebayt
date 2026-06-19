'use client';

import { useEffect, useState } from 'react';
import SiteShell from '@/components/SiteShell';
import BuyBox from '@/components/BuyBox';
import { getPricing } from '@/lib/api';
import { formatPrice } from '@/lib/format';

function Pricing({ tenant, token, commerceEnabled }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getPricing(tenant, token)
      .then((d) => active && setData(d))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [tenant, token]);

  if (!commerceEnabled) {
    return (
      <main className="site-section">
        <div className="site-section-heading"><div><h2>Pricing</h2></div></div>
        <p className="site-buybox-note">This academy isn’t selling access right now.</p>
      </main>
    );
  }

  if (error) return <main className="site-section"><p className="site-buybox-error">{error}</p></main>;
  if (!data) return <main className="site-section"><div className="site-skeleton" /></main>;

  return (
    <main className="site-section">
      <div className="site-section-heading">
        <div>
          <p className="site-eyebrow">All-access</p>
          <h2>Platform plans</h2>
        </div>
      </div>

      {data.plans.length === 0 ? (
        <p className="site-buybox-note">No platform plans are available yet.</p>
      ) : (
        <div className="site-pricing-grid">
          {data.plans.map((plan) => (
            <article key={plan.id} className="site-pricing-card">
              <h3>{plan.name || 'Platform access'}</h3>
              <strong className="site-pricing-amount">
                {plan.isFree ? 'Free' : formatPrice(plan.price, data.currency)}
              </strong>
              {/* Decision 8 — fixed-term timed access, never implies auto-renew. */}
              <p className="site-pricing-term">{plan.accessLabel}</p>
              <p className="site-pricing-blurb">Access every course on the platform for the access period.</p>
              <BuyBox
                commerceEnabled
                currency={data.currency}
                plans={[plan]}
                eligibility={data.eligibility}
                assetType="Platform"
              />
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default function PricingPage() {
  return <SiteShell>{(ctx) => <Pricing {...ctx} />}</SiteShell>;
}
