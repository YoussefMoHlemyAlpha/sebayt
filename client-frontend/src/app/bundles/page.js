'use client';

import { useEffect, useState } from 'react';
import SiteShell from '@/components/SiteShell';
import { getCatalog } from '@/lib/api';
import BundleCard from '@/components/BundleCard';

function Bundles({ tenant, token, commerceEnabled }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    getCatalog(tenant, token)
      .then((d) => active && setData(d))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [tenant, token]);

  if (error) return <main className="site-section"><p className="site-buybox-error">{error}</p></main>;
  if (!data) return <main className="site-section"><div className="site-skeleton" /></main>;

  const normalized = query.trim().toLowerCase();
  const bundles = (data.bundles || []).filter((bundle) =>
    normalized ? bundle.name.toLowerCase().includes(normalized) : true
  );

  return (
    <main className="site-section">
      <div className="site-section-heading">
        <div>
          <p className="site-eyebrow">Better together</p>
          <h2>Bundles</h2>
          <p className="site-section-description">
            Curated course collections available at one combined price.
          </p>
        </div>
      </div>

      <div className="site-catalog-tools" aria-label="Bundle search">
        <label className="site-catalog-search">
          <span>Search bundles</span>
          <input
            className="site-input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Bundle name"
          />
        </label>
      </div>

      {bundles.length === 0 ? (
        <div className="site-cart-empty">
          <h3>No bundles found</h3>
          <p>Try a broader search term.</p>
        </div>
      ) : (
        <div className="site-category-grid">
          {bundles.map((bundle) => (
            <BundleCard
              key={bundle.id}
              bundle={bundle}
              commerceEnabled={commerceEnabled && data.commerceEnabled}
              currency={data.currency}
            />
          ))}
        </div>
      )}
    </main>
  );
}

export default function BundlesPage() {
  return <SiteShell>{(ctx) => <Bundles {...ctx} />}</SiteShell>;
}
