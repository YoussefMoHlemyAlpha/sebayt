'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import SiteShell from '@/components/SiteShell';
import { getCatalog } from '@/lib/api';
import { assetUrl } from '@/lib/theme';

const EmptyImage = ({ label }) => (
  <div className="site-image-placeholder" aria-hidden="true">
    <span>{label}</span>
  </div>
);

function Instructors({ tenant, token }) {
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
  const instructors = (data.instructors || []).filter((instructor) => {
    if (!normalized) return true;
    return [instructor.name, instructor.description].some((value) =>
      String(value || '').toLowerCase().includes(normalized)
    );
  });

  return (
    <main className="site-section">
      <div className="site-section-heading">
        <div>
          <p className="site-eyebrow">Learn from experience</p>
          <h2>Instructors</h2>
          <p className="site-section-description">
            Meet the people teaching here and explore the courses they lead.
          </p>
        </div>
      </div>

      <div className="site-catalog-tools" aria-label="Instructor search">
        <label className="site-catalog-search">
          <span>Search instructors</span>
          <input
            className="site-input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name or expertise"
          />
        </label>
      </div>

      {instructors.length === 0 ? (
        <div className="site-cart-empty">
          <h3>No instructors found</h3>
          <p>Try a broader search term.</p>
        </div>
      ) : (
        <div className="site-instructor-grid">
          {instructors.map((instructor, index) => (
            <Link
              key={instructor.id}
              href={`/instructors/${instructor.id}`}
              className="site-instructor-card"
              aria-label={`View ${instructor.name}'s instructor profile`}
            >
              <div className="site-instructor-photo">
                {instructor.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={assetUrl(instructor.photo)} alt={instructor.name} />
                ) : (
                  <EmptyImage label={(instructor.name || `${index + 1}`).slice(0, 1)} />
                )}
              </div>
              <div className="site-instructor-card-copy">
                <h3>{instructor.name}</h3>
                {instructor.description ? <p>{instructor.description}</p> : null}
                <span>
                  View profile
                  <span aria-hidden="true">→</span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}

export default function InstructorsPage() {
  return <SiteShell>{(ctx) => <Instructors {...ctx} />}</SiteShell>;
}
