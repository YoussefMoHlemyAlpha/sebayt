'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import SiteShell from '@/components/SiteShell';
import BuyBox from '@/components/BuyBox';
import { getCatalog } from '@/lib/api';
import { formatPrice } from '@/lib/format';

function Pricing({ tenant, token, commerceEnabled }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getCatalog(tenant, token)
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

  const currency = data.currency;
  const platformPlans = data.platform?.plans || [];
  const categories = (data.categories || []).filter((c) => c.plans && c.plans.length > 0);
  const bundles = (data.bundles || []).filter((b) => b.plans && b.plans.length > 0);
  const nothing = platformPlans.length === 0 && categories.length === 0 && bundles.length === 0;

  const navLinks = [
    platformPlans.length ? ['#platform', 'Platform'] : null,
    categories.length ? ['#categories', 'Categories'] : null,
    bundles.length ? ['#bundles', 'Bundles'] : null
  ].filter(Boolean);

  return (
    <main className="site-section site-plans-page">
      <div className="site-section-heading">
        <div>
          <p className="site-eyebrow">Choose your access</p>
          <h2>Plans &amp; pricing</h2>
          <p className="site-section-description">
            Buy all-access platform plans, a full learning track by category, or a curated
            bundle. Access periods are fixed-term and never auto-renew.
          </p>
        </div>
      </div>

      {nothing ? (
        <p className="site-buybox-note">No plans are available yet.</p>
      ) : (
        <>
          {navLinks.length > 1 ? (
            <nav className="site-plans-nav" aria-label="Plan types">
              {navLinks.map(([href, label]) => (
                <a key={href} href={href}>{label}</a>
              ))}
            </nav>
          ) : null}

          {platformPlans.length > 0 ? (
            <section id="platform" className="site-plans-group">
              <h3 className="site-plans-group-title">Platform access</h3>
              <div className="site-pricing-grid">
                {platformPlans.map((plan) => (
                  <article key={plan.id} className="site-pricing-card">
                    <h3>{plan.name || 'Platform access'}</h3>
                    <strong className="site-pricing-amount">
                      {plan.isFree ? 'Free' : formatPrice(plan.price, currency)}
                    </strong>
                    <p className="site-pricing-term">{plan.accessLabel}</p>
                    <p className="site-pricing-blurb">
                      Access every published course for the stated period.
                    </p>
                    <BuyBox
                      commerceEnabled
                      currency={currency}
                      plans={[plan]}
                      eligibility={data.platform.eligibility}
                      assetType="Platform"
                    />
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {categories.length > 0 ? (
            <section id="categories" className="site-plans-group">
              <h3 className="site-plans-group-title">Category plans</h3>
              <div className="site-pricing-grid">
                {categories.map((category) => (
                  <article key={category.id} className="site-pricing-card">
                    <h3>{category.name}</h3>
                    <strong className="site-pricing-amount">
                      {category.cheapestPrice <= 0
                        ? 'Free'
                        : `From ${formatPrice(category.cheapestPrice, currency)}`}
                    </strong>
                    <p className="site-pricing-blurb">
                      Unlock every course in the{' '}
                      <Link href={`/categories/${category.id}`}>{category.name}</Link> track.
                    </p>
                    <BuyBox
                      commerceEnabled
                      currency={currency}
                      plans={category.plans}
                      eligibility={category.eligibility}
                      assetType="Category"
                    />
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {bundles.length > 0 ? (
            <section id="bundles" className="site-plans-group">
              <h3 className="site-plans-group-title">Bundles</h3>
              <div className="site-pricing-grid">
                {bundles.map((bundle) => (
                  <article key={bundle.id} className="site-pricing-card">
                    <h3>{bundle.name}</h3>
                    <strong className="site-pricing-amount">
                      {bundle.cheapestPrice <= 0
                        ? 'Free'
                        : `From ${formatPrice(bundle.cheapestPrice, currency)}`}
                    </strong>
                    <p className="site-pricing-term">
                      {bundle.courseCount} course{bundle.courseCount === 1 ? '' : 's'}
                    </p>
                    <p className="site-pricing-blurb">
                      <Link href={`/bundles/${bundle.id}`}>View what’s included →</Link>
                    </p>
                    <BuyBox
                      commerceEnabled
                      currency={currency}
                      plans={bundle.plans}
                      eligibility={bundle.eligibility}
                      assetType="Bundle"
                    />
                  </article>
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}

export default function PricingPage() {
  return <SiteShell>{(ctx) => <Pricing {...ctx} />}</SiteShell>;
}
