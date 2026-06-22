'use client';

import { useEffect, useState } from 'react';
import SiteShell from '@/components/SiteShell';
import { getCatalog } from '@/lib/api';
import CategoryCard from '@/components/CategoryCard';

function Categories({ tenant, token, commerceEnabled }) {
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
  const categories = (data.categories || []).filter((category) =>
    normalized ? category.name.toLowerCase().includes(normalized) : true
  );

  return (
    <main className="site-section">
      <div className="site-section-heading">
        <div>
          <p className="site-eyebrow">Browse by track</p>
          <h2>Categories</h2>
          <p className="site-section-description">
            Explore every learning track and unlock a whole category at once.
          </p>
        </div>
      </div>

      <div className="site-catalog-tools" aria-label="Category search">
        <label className="site-catalog-search">
          <span>Search categories</span>
          <input
            className="site-input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Category name"
          />
        </label>
      </div>

      {categories.length === 0 ? (
        <div className="site-cart-empty">
          <h3>No categories found</h3>
          <p>Try a broader search term.</p>
        </div>
      ) : (
        <div className="site-category-grid">
          {categories.map((category, index) => (
            <CategoryCard
              key={category.id}
              category={category}
              index={index}
              commerceEnabled={commerceEnabled && data.commerceEnabled}
              currency={data.currency}
            />
          ))}
        </div>
      )}
    </main>
  );
}

export default function CategoriesPage() {
  return <SiteShell>{(ctx) => <Categories {...ctx} />}</SiteShell>;
}
